import { redirect } from "next/navigation";
import { getDashboardContext } from "../../lib/dashboardContext";
import DashboardShell from "./DashboardShell";
import { siteUrl } from "../../lib/session";
import { shellFor } from "../../lib/portals/shell";
import { UnauthorizedState } from "./states";
import "../join/join.css";
import "../login/login.css";
import "./dashboard.css";
import "./_portals/portals.css";

// Layouts are not re-rendered on client-side navigation, so this is a convenience only:
// every page below calls getDashboardContext() again and enforces access itself.
export default async function DashboardLayout({ children }: { children: React.ReactNode }) {
  const ctx = await getDashboardContext();
  if (ctx.status === "anonymous") redirect("/login");

  if (ctx.status === "unknown-role") {
    // Signed in, but the stored role has no dashboard. Show nothing from the app, only a way out.
    return (
      <div className="rv">
        <main className="auth"><div className="auth-card">
          <UnauthorizedState title="Your account has no dashboard yet" body="Your account's role isn't recognised, so we can't show a dashboard. Please sign out and contact support." action="signout" />
        </div></main>
      </div>
    );
  }

  const { user, dash } = ctx;
  // the same navigation in every Member portal (src/lib/memberNav.ts), "My Contributions" included; a role portal also gets its name,
  // "View website" and the count beside My Contributions (src/lib/portals/shell.ts)
  const site = siteUrl();
  const { items, website, portalName, counts, row } = await shellFor(ctx, site);
  return <DashboardShell userName={user.fullName} roleLabel={dash.label} items={items} site={site} website={website} portalName={portalName} counts={counts} row={row}>{children}</DashboardShell>;
}
