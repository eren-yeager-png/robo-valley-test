// The role portals' pages: Home (welcome, four summary cards, two panels, "Your first month", "What you get"), the limited
// "Your account is being checked" Home of a sensitive role an administrator has not verified yet, and the ONE generic module page.
// Called from src/app/dashboard/page.tsx and [section]/page.tsx with the context getDashboardContext() returned (role from the
// database, the switcher's role already applied). The Student is never handled here (its pages are the Student Dashboard).
import Link from "next/link";
import { notFound, redirect } from "next/navigation";
import type { DashboardContext } from "../../../lib/dashboardContext";
import { isKnownSectionSlug } from "../../../lib/dashboardConfig";
import { pool } from "../../../lib/db";
import { checklistFor, monthOf, samplesFor } from "../../../lib/portals/access";
import { aliasOf, portalModuleOf, ROLE_PORTALS } from "../../../lib/portals/modules";
import { hasPortalShell, isNewPortalRole } from "../../../lib/portals/portalMap";
import { SAMPLES } from "../../../lib/portals/samples";
import { isPending } from "../../../lib/portals/shell";
import { VALUE } from "../../../lib/roleValue";
import { Blocks, EmptyModule, EmptyPanel, Kpis, PanelView, SampleBadge } from "./blocks";
import Checklist from "./Checklist";

type Ok = Extract<DashboardContext, { status: "ok" }>;
const firstName = (n: string) => n.trim().split(/\s+/)[0] || "there";

/**
 * A Parent used as a SECOND role: the Family portal's earlier Home shows the main role's own account and profile questions, which
 * would mix two roles, so the person gets a clean Home of the role instead. A Parent's own Home (Parent as main role) is unchanged.
 */
const secondParent = (ctx: Ok) => ctx.user.role === "PA" && !ctx.portal.active.main;

/** Does the role portal draw this person's Home? (the ten new portal roles, and a Parent used as a second role) */
export const portalHandlesHome = (ctx: Ok) => isNewPortalRole(ctx.user.role) || secondParent(ctx);

export async function portalHomePage(ctx: Ok) {
  if (secondParent(ctx)) return <SecondRoleHome ctx={ctx} />;
  if (isPending(ctx)) return <PendingHome ctx={ctx} />;
  const role = ctx.user.role;
  const cfg = ROLE_PORTALS[role]!;
  const [tagline, gets] = VALUE[role]!;
  const sample = samplesFor(ctx.user) ? SAMPLES[role]?.home ?? null : null;
  let list = { ready: false, done: [] as number[] };
  try { list = await checklistFor(pool as never, ctx.user.id, role); } catch { console.error("portal: the checklist could not be read"); }
  const panels = SAMPLES[role]?.home?.panels ?? [];
  return (
    <>
      <header className="dhead">
        <span className="badge">{ctx.dash.label}</span>
        <h1>Welcome, {firstName(ctx.user.fullName)}</h1>
        <p className="muted">{tagline}</p>
        {sample && <SampleBadge />}
      </header>
      {sample ? <Kpis items={sample.kpis} /> : <Kpis items={cfg.tiles.map((t) => ["—", t])} empty />}
      <div className="rvp-g2">
        {sample ? sample.panels.map((p) => <PanelView key={p.title} p={p} />)
          : panels.map((p) => <EmptyPanel key={p.title} title={p.title} text="Nothing to show yet. This fills in as you start using RoboValley." />)}
      </div>
      <div className="rvp-g2">
        <section className="rvp-pn" aria-labelledby="rvp-month"><h2 id="rvp-month">Your first month</h2>
          <Checklist role={role} items={monthOf(role)} initial={list.done} ready={list.ready} />
        </section>
        <section className="rvp-pn" aria-labelledby="rvp-gets"><h2 id="rvp-gets">What you get</h2>
          <div className="rvp-getl">{gets.map((g, i) => <Link key={g} href={`/dashboard/${cfg.getsTarget[i] ?? ""}`}>{g} <span aria-hidden="true">→</span></Link>)}</div>
        </section>
      </div>
    </>
  );
}

function SecondRoleHome({ ctx }: { ctx: Ok }) {
  const main = ctx.portal.roles.find((r) => r.main);
  return (
    <>
      <header className="dhead">
        <span className="badge">{ctx.dash.label}</span>
        <h1>Welcome, {firstName(ctx.user.fullName)}!</h1>
        <p className="muted">{VALUE[ctx.user.role]?.[0]}</p>
      </header>
      <p className="rvp-note">You are using your second role. Your profile questions belong to your main role{main ? ` (${main.label})` : ""}; switch roles with the Role menu at the top.</p>
      <section className="rvp-pn" aria-labelledby="rvp-glance"><h2 id="rvp-glance">At a glance for {ctx.dash.label}</h2>
        <Kpis items={ctx.dash.tiles.map((t) => ["—", t])} empty />
      </section>
      <div className="rvp-acts">{ctx.dash.quickActions.map((q) => <Link key={q.href} className="rvp-sm" href={q.href}>{q.label}</Link>)}</div>
    </>
  );
}

function PendingHome({ ctx }: { ctx: Ok }) {
  const role = ctx.user.role;
  const asked = ctx.portal.active.status === "documents_requested";
  const gets = VALUE[role]?.[1] ?? [];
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
        <li className="now"><b>Admin review</b><span>{asked ? "more documents asked" : "pending"}</span></li>
        <li><b>Full dashboard</b><span>after approval</span></li>
      </ol>
      {asked && <p className="rvp-note warn" role="status">An administrator has asked for more details about your role. Please complete your profile, and use Contact Us on the website if you need help.</p>}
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
      {samplesFor(ctx.user) && <p className="rvp-note">Demo tip: sign in as the demo Admin, open Role verification and approve this account, then sign back in as this user.</p>}
    </>
  );
}

/**
 * A role portal's module page, or null when the existing page should answer (the Student, a Parent's earlier sections). Another
 * role's page sends the person back to their own portal; an earlier slug opens the module that replaced it; anything else is 404.
 */
export async function portalSectionPage(ctx: Ok, slug: string) {
  const role = ctx.user.role;
  if (!hasPortalShell(role)) return null;
  const mod = portalModuleOf(role, slug);
  if (!mod) {
    if (role === "PA") return null; // the Family portal's earlier sections stay exactly as they were
    const alias = aliasOf(role, slug);
    if (alias) redirect(`/dashboard/${alias}`);
    if (isKnownSectionSlug(slug)) redirect("/dashboard"); // another role's page: back to your own portal
    notFound();
  }
  if (isPending(ctx)) redirect("/dashboard"); // not verified yet: no student or school data, only the limited Home
  const blocks = samplesFor(ctx.user) ? SAMPLES[role]?.modules[mod.slug] ?? null : null;
  return (
    <>
      <header className="dhead">
        <span className="badge">{ctx.dash.label}</span>
        <h1>{mod.label}</h1>
        <p className="muted">{mod.description}</p>
        {blocks && <SampleBadge />}
      </header>
      {blocks ? <><Blocks blocks={blocks} /><p className="muted rvp-small">Sample page: the buttons are not connected yet.</p></> : <EmptyModule text={mod.empty} />}
    </>
  );
}
