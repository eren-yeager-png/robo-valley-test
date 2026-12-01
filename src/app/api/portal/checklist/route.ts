import { getCurrentUser } from "../../../../lib/currentUser";
import { pool } from "../../../../lib/db";
import { json, readJson, sameOrigin } from "../../../../lib/http";
import { setChecklist } from "../../../../lib/portals/access";

export const runtime = "nodejs";

// "Your first month" on a portal's Home: tick or untick one line. Only the signed-in person's own checklist, only for a role the
// database says they hold (403 otherwise), only a line that exists for that role (404 otherwise).
export async function POST(req: Request) {
  if (!sameOrigin(req)) return json({ success: false, error: "FORBIDDEN", message: "Request blocked." }, 403);
  const me = await getCurrentUser();
  if (!me) return json({ success: false, error: "UNAUTHENTICATED", message: "Please sign in." }, 401);
  const parsed = await readJson(req, 1024);
  if ("error" in parsed) return parsed.error;
  const b = parsed.body as Record<string, unknown> | null;
  if (!b || typeof b !== "object" || Array.isArray(b)) return json({ success: false, error: "BAD_REQUEST", message: "Invalid request." }, 400);
  try {
    const r = await setChecklist(pool as never, me, b.role, b.item, b.done);
    if ("error" in r) return json({ success: false, error: r.error, message: r.message }, r.status);
    return json({ success: true, done: r.done });
  } catch {
    console.error("portal: the checklist could not be saved");
    return json({ success: false, error: "SERVER_ERROR", message: "Something went wrong. Please try again." }, 500);
  }
}
