import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { pool } from "../../../lib/db";
import { DEMO_DOMAIN, demoPickerOn, portalState } from "../../../lib/portals/access";
import { ROLES } from "../../../lib/roles";
import "../../join/join.css";
import "../../login/login.css";
import "../../dashboard/dashboard.css";
import "../../dashboard/_portals/portals.css";

export const metadata: Metadata = { title: "Demo accounts | RoboValley", robots: { index: false, follow: false } };
export const dynamic = "force-dynamic";

const label = (role: string) => (role === "admin" ? "Admin" : role === "moderator" ? "Moderator" : ROLES.find((r) => r[0] === role)?.[1] ?? role);

// DEMO ONLY (local or preview copies with DEMO_MODE=1): pick any demo account and see its portal, without a password. 404 everywhere
// else, including every production build. Lists only accounts at the reserved demo domain (scripts/seed-role-portals-demo.mjs).
export default async function DemoSignInPage() {
  if (!demoPickerOn()) notFound();
  const { rows } = await pool.query(
    "SELECT id, full_name, role FROM users WHERE lower(email) LIKE $1 ORDER BY CASE WHEN role IN ('admin', 'moderator') THEN 1 ELSE 0 END, id", [`%@${DEMO_DOMAIN}`]);
  const accounts = await Promise.all(rows.map(async (u) => {
    const member = ROLES.some((r) => r[0] === u.role);
    const s = member ? await portalState(pool as never, { id: u.id, role: String(u.role) }).catch(() => null) : null;
    const roles = s ? s.roles.map((r) => r.label + (r.status === "verified" ? "" : " (pending verification)")).join(" + ") : label(String(u.role));
    return { id: String(u.id), name: String(u.full_name), roles };
  }));
  return (
    <div className="rv"><main className="auth"><div className="auth-card" style={{ maxWidth: 760 }}>
      <span className="badge warn">Demo only</span>
      <h1>Demo accounts</h1>
      <p className="muted">Sample data only. Pick anyone to see their portal. The real sign-in (email and password) is unchanged, and this page does not exist on the live site.</p>
      {accounts.length === 0 ? <p className="muted">No demo accounts yet. Run the demo seed (scripts/seed-role-portals-demo.mjs) first.</p> : (
        <ul className="rvp-li">
          {accounts.map((a) => (
            <li key={a.id}>
              <span><b>{a.name}</b><br /><small className="muted">{a.roles}</small></span>
              <form method="post" action="/api/demo/sign-in"><input type="hidden" name="id" value={a.id} /><button className="rvp-sm pri" type="submit">Sign in as</button></form>
            </li>
          ))}
        </ul>
      )}
    </div></main></div>
  );
}
