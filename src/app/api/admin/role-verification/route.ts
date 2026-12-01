import { pool } from "../../../../lib/db";
import { requireAdmin } from "../../../../lib/admin";
import { json, readJson } from "../../../../lib/http";
import { approveRole, verificationQueue } from "../../../../lib/portals/access";
import { audit } from "../../../../lib/portalAudit";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

// Role verification (administrators only). GET: the sensitive roles that wait. POST { userId }: approve that person's role (their full
// portal opens). Unknown person, a malformed id or a role that needs no check: 404. Each approval goes to the Audit Log (migration 030;
// skipped without it).
export async function GET(req: Request) {
  const auth = await requireAdmin(req); if (auth.response) return auth.response;
  try {
    const q = await verificationQueue(pool as never);
    return json({ success: true, ready: q.ready, rows: q.rows });
  } catch {
    console.error("admin role verification: the queue could not be read");
    return json({ success: false, error: "SERVER_ERROR", message: "The queue could not be loaded. Please try again." }, 500);
  }
}

export async function POST(req: Request) {
  const auth = await requireAdmin(req); if (auth.response) return auth.response;
  if (auth.admin.mustChangePassword) return json({ success: false, error: "PASSWORD_CHANGE_REQUIRED", message: "Change your password first." }, 403);
  const parsed = await readJson(req, 1024);
  if ("error" in parsed) return parsed.error;
  const b = parsed.body as Record<string, unknown> | null;
  if (!b || typeof b !== "object" || Array.isArray(b)) return json({ success: false, error: "BAD_REQUEST", message: "Invalid request." }, 400);
  try {
    const r = await approveRole(pool as never, auth.admin, b.userId);
    if ("error" in r) return json({ success: false, error: r.error, message: r.message }, r.status);
    await audit(pool as never, {
      actorId: Number(auth.admin.id), actorName: auth.admin.fullName, role: "admin",
      action: "role_verified", targetType: "user", targetId: Number(b.userId), meta: { roleLabel: r.roleLabel, person: r.name },
    });
    return json({ success: true, message: `${r.name} is verified as ${r.roleLabel}.` });
  } catch {
    console.error("admin role verification: the approval could not be saved");
    return json({ success: false, error: "SERVER_ERROR", message: "Something went wrong. Nothing was changed. Please try again." }, 500);
  }
}
