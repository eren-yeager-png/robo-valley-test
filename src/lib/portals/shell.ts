// What the Member portal's shell (src/app/dashboard/DashboardShell.tsx) shows for the signed-in person: the sidebar items and, for a
// role portal, the portal's name, "View website" and the role switcher. ONE place, used by the dashboard layout and by the shared
// My Contributions page, so both always agree. The Student (until phase 6) gets exactly what it had: its items, nothing else.
import type { DashboardContext } from "../dashboardContext";
import { pool } from "../db";
import { memberNavItems, MY_CONTRIBUTIONS, type NavItem } from "../memberNav";
import { myContributionCount } from "./access";
import { hasPortalShell, isSensitiveRole, portalOf, PORTALS } from "./portalMap";

type Ok = Extract<DashboardContext, { status: "ok" }>;
export type RoleChoice = { code: string; label: string };
export type ShellExtras = {
  items: NavItem[]; website?: string; portalName?: string; switcher?: { roles: RoleChoice[]; active: string };
  /** a number beside a sidebar item, by its address (My Contributions) */
  counts?: Record<string, number>;
};

/** A sensitive role that an administrator has not verified yet: the limited "being checked" portal. */
export const isPending = (ctx: Ok) => isSensitiveRole(ctx.user.role) && ctx.portal.active.status !== "verified";

export async function shellFor(ctx: Ok, site: string): Promise<ShellExtras> {
  const switcher = ctx.portal.roles.length > 1 ? { roles: ctx.portal.roles.map((r) => ({ code: r.code, label: r.label })), active: ctx.user.role } : undefined;
  // a role without the portal pieces keeps its items; only a person with two or more roles also gets the switcher (to switch back)
  if (!hasPortalShell(ctx.user.role)) return switcher ? { items: memberNavItems(ctx.dash), switcher } : { items: memberNavItems(ctx.dash) };
  const key = portalOf(ctx.user.role);
  let mine: number | null = null;
  try { mine = await myContributionCount(pool as never, ctx.user.id); } catch { console.error("portal: the contribution count could not be read"); }
  return {
    items: memberNavItems(ctx.dash, { limited: isPending(ctx) }),
    website: site,
    portalName: key ? PORTALS[key].label : undefined,
    switcher,
    counts: mine === null ? undefined : { [MY_CONTRIBUTIONS.href]: mine },
  };
}
