import { redirect } from "next/navigation";
import { ADMIN_HOME, ADMIN_ROLE } from "./admin";
import { getCurrentUser, type CurrentUser } from "./currentUser";
import { getRoleDashboard, type RoleDashboard } from "./dashboardConfig";
import { pool } from "./db";
import { MODERATOR_ROLE, reviewerLanding } from "./reviewerHome";
import { portalState, statusOf, type PortalState } from "./portals/access";

export type DashboardContext =
  | { status: "anonymous" } // not signed in -> redirect to /login
  | { status: "unknown-role"; user: CurrentUser } // signed in, but the role has no dashboard
  | { status: "ok"; user: CurrentUser; dash: RoleDashboard; portal: PortalState };

/**
 * The single entry point every dashboard page AND the layout must call. The role comes from the
 * database (via getCurrentUser), never from the URL, a query string, a cookie value or localStorage.
 * Layouts are not re-run on client-side navigation, so each page must call this itself.
 *
 * An administrator (database role "admin", the same rule requireAdmin uses) has no role dashboard here: they are
 * sent to their own admin dashboard. Because every dashboard page and the layout go through this function, that one
 * redirect covers them all. Only the exact stored value "admin" counts; nothing from the browser is trusted.
 */
export async function getDashboardContext(): Promise<DashboardContext> {
  const user = await getCurrentUser();
  if (!user) return { status: "anonymous" };
  if (user.role === ADMIN_ROLE) redirect(ADMIN_HOME);
  if (user.role === MODERATOR_ROLE) { // a dedicated moderator account: its dashboard is the Admin Portal (only while it is a reviewer)
    const landing = await reviewerLanding(pool as never, Number(user.id), user.role);
    if (landing) redirect(landing);
  }
  if (!getRoleDashboard(user.role)) return { status: "unknown-role", user };
  // Role portals (src/lib/portals/access.ts): a person may hold more than one role; the portal shows the one they used last. From here
  // on ctx.user.role IS that role (checked against the database, never taken from the browser), so every page and section check below
  // follows the role switcher. Without migration 035, or if the lookup fails, it is simply the main role, as before.
  let portal: PortalState;
  try {
    portal = await portalState(pool as never, user);
  } catch {
    console.error("dashboard: the roles could not be read, using the main role"); // no ids or details in logs
    const only = { code: user.role, label: getRoleDashboard(user.role)!.label, status: statusOf(user.role, null), main: true };
    portal = { ready: false, roles: [only], active: only };
  }
  const role = portal.active.code;
  const dash = getRoleDashboard(role)!;
  return { status: "ok", user: role === user.role ? user : { ...user, role }, dash, portal };
}
