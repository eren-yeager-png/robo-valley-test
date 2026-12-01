// The Member portals' navigation (Student, Teacher, Parent and every other role): ONE list, used by the dashboard layout and by the
// shared "My Contributions" page, so every portal shows the same items in the same order and the current one is highlighted.
import type { RoleDashboard } from "./dashboardConfig";
import { hasPortalShell } from "./portals/portalMap";

export type NavItem = { href: string; label: string };
export const MY_CONTRIBUTIONS: NavItem = { href: "/my-contributions", label: "My Contributions" };
/** The role portals' shared "Contribute" item, added at the END of the shared group (nothing before it moves); /contribute routes by role. */
export const CONTRIBUTE: NavItem = { href: "/contribute", label: "Contribute" };

/**
 * Home, the role's own sections, Sectors, My Contributions, Notifications, Profile & settings; for a role portal (portalMap.ts: every
 * role but the Student, whose portal stays exactly as it is until phase 6) then Contribute. `limited` (a sensitive role an
 * administrator has not verified yet): Home and the shared items only, none of the role's own sections.
 */
export function memberNavItems(dash: Pick<RoleDashboard, "sections"> & { code?: string }, opts: { limited?: boolean } = {}): NavItem[] {
  return [
    { href: "/dashboard", label: "Home" },
    ...(opts.limited ? [] : dash.sections.map((s) => ({ href: `/dashboard/${s.slug}`, label: s.label }))),
    { href: "/dashboard/sectors", label: "Sectors" },
    MY_CONTRIBUTIONS,
    { href: "/dashboard/notifications", label: "Notifications" },
    { href: "/dashboard/profile", label: "Profile & settings" },
    ...(hasPortalShell(dash.code) ? [CONTRIBUTE] : []),
  ];
}
