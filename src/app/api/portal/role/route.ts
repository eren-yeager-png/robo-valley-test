import { getCurrentUser } from "../../../../lib/currentUser";
import { pool } from "../../../../lib/db";
import { json, readJson, sameOrigin } from "../../../../lib/http";
import { switchRole } from "../../../../lib/portals/access";

export const runtime = "nodejs";

// The portal header's role switcher. Who is asking comes from the verified session and the database; the chosen role is only checked
// against the roles the database says this person holds (403 for any other, nothing written). Remembered as the last role used.
export async function POST(req: Request) {
  if (!sameOrigin(req)) return json({ success: false, error: "FORBIDDEN", message: "Request blocked." }, 403);
  const me = await getCurrentUser();
  if (!me) return json({ success: false, error: "UNAUTHENTICATED", message: "Please sign in." }, 401);
  const parsed = await readJson(req, 1024);
  if ("error" in parsed) return parsed.error;
  const b = parsed.body as Record<string, unknown> | null;
  if (!b || typeof b !== "object" || Array.isArray(b)) return json({ success: false, error: "BAD_REQUEST", message: "Invalid request." }, 400);
  try {
    const r = await switchRole(pool as never, me, b.role);
    if ("error" in r) return json({ success: false, error: r.error, message: r.message }, r.status);
    return json({ success: true, role: r.role });
  } catch {
    console.error("portal: the role could not be switched"); // no ids or details in logs
    return json({ success: false, error: "SERVER_ERROR", message: "Something went wrong. Please try again." }, 500);
  }
}
