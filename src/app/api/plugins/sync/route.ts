// Contribution Portal, Phase C: the WordPress website sends its plugins' field registrations here (the RoboValley Contribution plugin
// 1.6.0, server to server; never a browser). Body: { plugins: [{ key, name, version, description, fields: [{ sector, slug?, name,
// description? }] }], uninstalled: [keys] } (the whole list each time: a plugin missing from it is disabled; see src/lib/pluginRegistry.ts).
// Signed with a shared secret, the same in both places (RV_PLUGIN_SYNC_SECRET here, RV_CONTRIBUTION_SYNC_SECRET in wp-config.php):
//   X-RV-Signature: t=<unix seconds>,v1=<hex HMAC-SHA256(secret, "<t>.<raw body>")>
// It answers 503 while no secret (at least 32 characters) is set, 401 for a missing, wrong or older-than-5-minutes signature, 400 for a
// malformed list. It can only manage the plugin registry and the plugins' own fields: never a contribution, a decision or a role.
import { createHmac, timingSafeEqual } from "node:crypto";
import { pool } from "../../../../lib/db";
import { json } from "../../../../lib/http";
import { parseSnapshot, syncPlugins } from "../../../../lib/pluginRegistry";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";
const MAX_BODY = 64 * 1024;
const SKEW_SECONDS = 300;

/** The signature check (not exported: a route file may only export Next's own names; the tests sign their requests the same way). */
function verify(secret: string, header: string, raw: string, now = Math.floor(Date.now() / 1000)): boolean {
  const parts = Object.fromEntries(header.split(",").map((x) => x.trim().split("=")).filter((x) => x.length === 2)) as Record<string, string>;
  const t = Number(parts.t);
  if (!Number.isSafeInteger(t) || Math.abs(now - t) > SKEW_SECONDS || !/^[0-9a-f]{64}$/.test(parts.v1 ?? "")) return false;
  const want = createHmac("sha256", secret).update(`${t}.${raw}`).digest();
  const got = Buffer.from(parts.v1, "hex");
  return got.length === want.length && timingSafeEqual(got, want);
}

export async function POST(req: Request) {
  const secret = process.env.RV_PLUGIN_SYNC_SECRET ?? "";
  if (secret.length < 32) return json({ success: false, error: "NOT_CONFIGURED", message: "Plugin sync is not configured on this server (RV_PLUGIN_SYNC_SECRET)." }, 503);
  const raw = await req.text();
  if (raw.length > MAX_BODY) return json({ success: false, error: "TOO_LARGE", message: "The list is too large." }, 413);
  if (!verify(secret, req.headers.get("x-rv-signature") ?? "", raw)) return json({ success: false, error: "UNAUTHORIZED", message: "The signature is missing, wrong or too old." }, 401);
  let body: unknown;
  try { body = JSON.parse(raw); } catch { return json({ success: false, error: "VALIDATION_FAILED", message: "The body is not JSON." }, 400); }
  const parsed = parseSnapshot(body);
  if ("error" in parsed) return json({ success: false, error: "VALIDATION_FAILED", message: parsed.error }, 400);
  try {
    const r = await syncPlugins(pool as never, parsed.snapshot);
    if ("error" in r) return json({ success: false, error: r.error, message: r.message }, r.status);
    return json({ success: true, ...r.result });
  } catch {
    console.error("plugin sync failed: server error"); // no keys, names or SQL in the log
    return json({ success: false, error: "SERVER_ERROR", message: "The list could not be applied. Nothing was changed." }, 500);
  }
}
