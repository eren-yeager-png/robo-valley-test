// What the Member portal's shell (src/app/dashboard/DashboardShell.tsx) shows for the signed-in person: the sidebar items and, for a
// portal role, the portal's name, "View website" and the count beside My Contributions. ONE place, used by the dashboard layout and by
// the shared My Contributions page, so both always agree. A role without the portal's pieces gets exactly what it had: its items.
import type { DashboardContext } from "../dashboardContext";
import { pool } from "../db";
import { memberNavItems, MY_CONTRIBUTIONS, type NavItem } from "../memberNav";
import { myContributionCount } from "./access";
import { hasPortalShell, isNewPortalRole, portalOf, PORTALS } from "./portalMap";

type Ok = Extract<DashboardContext, { status: "ok" }>;
export type ShellExtras = {
  items: NavItem[]; website?: string; portalName?: string;
  /** a number beside a sidebar item, by its address (My Contributions) */
  counts?: Record<string, number>;
  /** phones and tablets: the sidebar as a row under the header instead of behind Menu. The new portals only: the Parent is add-only,
   *  so it keeps main's Menu and drawer exactly as they are. */
  row?: boolean;
};

/** A sensitive portal role that an administrator has not verified yet: the limited "being checked" portal (Role verification). */
export const isPending = (ctx: Ok) => isNewPortalRole(ctx.user.role) && !ctx.verified;

export async function shellFor(ctx: Ok, site: string): Promise<ShellExtras> {
  if (!hasPortalShell(ctx.user.role)) return { items: memberNavItems(ctx.dash) };
  const key = portalOf(ctx.user.role);
  let mine: number | null = null;
  try { mine = await myContributionCount(pool as never, ctx.user.id); } catch { console.error("portal: the contribution count could not be read"); }
  return {
    items: memberNavItems(ctx.dash, { limited: isPending(ctx) }),
    website: site,
    portalName: key ? PORTALS[key].label : undefined,
    counts: mine === null ? undefined : { [MY_CONTRIBUTIONS.href]: mine },
    row: isNewPortalRole(ctx.user.role),
  };
}
