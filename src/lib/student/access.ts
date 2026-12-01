// Who may use the Student Dashboard's records and endpoints: a signed-in account whose role IN THE DATABASE is the student role.
// The role and the user id always come from the verified session and a fresh read of the account (getCurrentUser), never from the
// URL, a query string, the request body, a cookie value or local storage. Every query below the guards uses that id.
import { getCurrentUser, type CurrentUser } from "../currentUser";
import { json, sameOrigin } from "../http";

export const STUDENT_ROLE = "ST";
export const isStudentRole = (role: unknown): boolean => role === STUDENT_ROLE;

export type StudentApiAccess = { user: CurrentUser; userId: number } | { res: Response };

/**
 * For the Student Dashboard's API routes. 401 when nobody is signed in, 403 for any other role (and for a cross-site write), else the
 * student. `write` adds the same-origin check the other write endpoints use (the session cookie is SameSite=Lax as well).
 */
export async function studentApi(req: Request, { write = false }: { write?: boolean } = {}): Promise<StudentApiAccess> {
  if (write && !sameOrigin(req)) return { res: json({ success: false, error: "FORBIDDEN", message: "Request blocked." }, 403) };
  const user = await getCurrentUser();
  if (!user) return { res: json({ success: false, error: "UNAUTHENTICATED", message: "Please sign in." }, 401) };
  if (!isStudentRole(user.role)) return { res: json({ success: false, error: "FORBIDDEN", message: "This is for student accounts only." }, 403) };
  const userId = Number(user.id);
  if (!Number.isSafeInteger(userId) || userId <= 0) return { res: json({ success: false, error: "UNAUTHENTICATED", message: "Please sign in." }, 401) };
  return { user, userId };
}

/** A record id from a URL segment: a positive whole number, or null (the caller answers 404, so nothing about other rows leaks). */
export function recordId(raw: unknown): number | null {
  if (typeof raw !== "string" || !/^[1-9][0-9]{0,9}$/.test(raw)) return null;
  const n = Number(raw);
  return n <= 2_147_483_647 ? n : null;
}
