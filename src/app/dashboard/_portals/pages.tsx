// The role portals' two additions to the EXISTING Member portal pages (src/app/dashboard):
//   * PendingHome: the limited "Your account is being checked" Home of a sensitive role an administrator has not verified yet (Role
//     verification, the minimal gate before any student or school data). Its sidebar holds only the shared items (shell.ts).
//   * HomeExtras: added at the END of a portal role's existing Home, after everything that was there: "Your first month" (read only)
//     and "What you get", both the Join page's own "View value" text (src/lib/roleValue.ts), each "What you get" line opening the
//     existing page it is about (src/lib/portals/home.ts). No new numbers, no new pages.
import Link from "next/link";
import type { DashboardContext } from "../../../lib/dashboardContext";
import { demoAccount } from "../../../lib/portals/access";
import { GETS_LINKS } from "../../../lib/portals/home";
import { hasHomeExtras } from "../../../lib/portals/portalMap";
import { isPending } from "../../../lib/portals/shell";
import { VALUE } from "../../../lib/roleValue";

type Ok = Extract<DashboardContext, { status: "ok" }>;

/** True while a sensitive portal role waits for an administrator: Home is PendingHome and every section opens Home instead. */
export const portalPending = (ctx: Ok) => isPending(ctx);

export function PendingHome({ ctx }: { ctx: Ok }) {
  const gets = VALUE[ctx.user.role]?.[1] ?? [];
  return (
    <>
      <header className="dhead">
        <span className="badge warn">Pending verification</span>
        <h1>Your account is being checked</h1>
        <p className="muted">We verify this role before it can see student or school data. This usually takes 1–2 working days.</p>
      </header>
      <ol className="rvp-steps" aria-label="Verification steps">
        <li className="done"><b>Signed up</b><span>as {ctx.dash.label}</span></li>
        <li className="done"><b>Details sent</b><span>your profile and organisation</span></li>
        <li className="now"><b>Admin review</b><span>pending</span></li>
        <li><b>Full dashboard</b><span>after approval</span></li>
      </ol>
      <div className="rvp-g2">
        <section className="rvp-pn"><h2>You can do now</h2>
          <ul className="rvp-li">
            <li><span>Browse sectors and the directory</span><Link className="rvp-sm" href="/dashboard/sectors">Open</Link></li>
            <li><span>Share an idea or problem</span><Link className="rvp-sm" href="/contribute" prefetch={false}>Contribute</Link></li>
            <li><span>See what you have shared</span><Link className="rvp-sm" href="/my-contributions">My Contributions</Link></li>
            <li><span>Complete your profile</span><Link className="rvp-sm" href="/dashboard/profile">Profile</Link></li>
          </ul>
        </section>
        <section className="rvp-pn"><h2>Unlocks after approval</h2>
          <ul className="rvp-li">{gets.map((g) => <li key={g}><span>{g}</span><span className="rvp-pill">Locked</span></li>)}</ul>
        </section>
      </div>
      {demoAccount(ctx.user) && <p className="rvp-note">Demo tip: sign in as the demo Admin, open Role verification and approve this account, then sign back in as this user.</p>}
    </>
  );
}

export function HomeExtras({ ctx }: { ctx: Ok }) {
  const role = ctx.user.role;
  if (!hasHomeExtras(role)) return null;
  const gets = VALUE[role]?.[1] ?? [];
  const month = VALUE[role]?.[2] ?? [];
  const links = GETS_LINKS[role] ?? [];
  return (
    <div className="rvp-g2">
      <section className="rvp-pn" aria-labelledby="rvp-month"><h2 id="rvp-month">Your first month</h2>
        <ol className="rvp-month">{month.map((m) => <li key={m}>{m}</li>)}</ol>
      </section>
      <section className="rvp-pn" aria-labelledby="rvp-gets"><h2 id="rvp-gets">What you get</h2>
        <div className="rvp-getl">
          {gets.map((g, i) => (links[i] ? <Link key={g} href={`/dashboard/${links[i]}`}>{g} <span aria-hidden="true">→</span></Link> : <span key={g}>{g}</span>))}
        </div>
      </section>
    </div>
  );
}
