// Contribution Portal, Phase C, administrators only: one plugin. Body: { "enabled": true | false } (disable: its fields are switched off
// for members; enable: they come back, also after an uninstall here) or { "action": "uninstall" } (its fields are archived; every
// contribution is kept). One transaction with its Audit Log row. This is the Admin's choice: the website's sync (WordPress's own
// activation, deactivation and deletion of the plugin) never switches back on what an Admin switched off (src/lib/pluginRegistry.ts).
import { requireAdmin } from "../../../../../lib/admin";
import { pool } from "../../../../../lib/db";
import { json, readJson } from "../../../../../lib/http";
import { setPluginEnabled, uninstallPlugin } from "../../../../../lib/pluginRegistry";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

export async function POST(req: Request, ctx: { params: Promise<{ key: string }> }) {
  const auth = await requireAdmin(req);
  if (auth.response) return auth.response;
  if (auth.admin.mustChangePassword) return json({ success: false, error: "PASSWORD_CHANGE_REQUIRED", message: "Please choose your own password first." }, 403);
  const parsed = await readJson(req, 1024);
  if ("error" in parsed) return parsed.error;
  const b = (parsed.body ?? {}) as { enabled?: unknown; action?: unknown };
  const key = (await ctx.params).key;
  const admin = { id: Number(auth.admin.id), name: auth.admin.fullName };
  try {
    const r = typeof b.enabled === "boolean" ? await setPluginEnabled(pool as never, admin, key, b.enabled)
      : b.action === "uninstall" ? await uninstallPlugin(pool as never, admin, key) : null;
    if (r === null) return json({ success: false, error: "VALIDATION_FAILED", message: "Send { enabled: true | false } or { action: \"uninstall\" }." }, 400);
    if ("error" in r) return json({ success: false, error: r.error, message: r.message }, r.status);
    return json({ success: true, message: r.message });
  } catch {
    console.error("plugin change failed: server error");
    return json({ success: false, error: "SERVER_ERROR", message: "We could not save the change. Please try again." }, 500);
  }
}
