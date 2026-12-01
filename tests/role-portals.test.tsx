// The role portals (phases 1-5): the ONE role -> portal map, every new role's Home and modules, the pending ("being checked") portal,
// the role switcher and checklist APIs (403 for a role that is not yours), Role verification (administrators only), direct-URL
// protection, the sample-data and demo-picker gates, the Student's portal unchanged, and the landing after sign-in.
// Real SQL on the in-process database with every migration (035 included); no real database.
import { renderToStaticMarkup } from "react-dom/server";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { seedUser, testDb } from "./helpers";
import { createSessionToken, destinationFor } from "../src/lib/session";

const m = vi.hoisted(() => ({ cookie: undefined as string | undefined }));
vi.mock("../src/lib/db", async () => { const c = await import("./helpers/currentPool"); return { get pool() { return c.getPool(); } }; });
vi.mock("next/headers", () => ({
  cookies: async () => ({ get: (n: string) => (n === "rv_session" && m.cookie ? { name: n, value: m.cookie } : undefined) }),
  headers: async () => new Headers({ host: "localhost" }),
}));
vi.mock("next/navigation", () => ({
  redirect: (to: string) => { throw new Error("REDIRECT:" + to); },
  notFound: () => { throw new Error("NOT_FOUND"); },
  usePathname: () => "/dashboard",
  useRouter: () => ({ push: vi.fn(), replace: vi.fn(), refresh: vi.fn() }),
}));

import DashboardLayout from "../src/app/dashboard/layout";
import DashboardHome from "../src/app/dashboard/page";
import SectionPage from "../src/app/dashboard/[section]/page";
import RoleVerificationPage from "../src/app/admin/role-verification/page";
import { POST as switchRoute } from "../src/app/api/portal/role/route";
import { POST as checklistRoute } from "../src/app/api/portal/checklist/route";
import { GET as queueRoute, POST as decideRoute } from "../src/app/api/admin/role-verification/route";
import { POST as demoSignIn } from "../src/app/api/demo/sign-in/route";
import { ROLE_DASHBOARDS } from "../src/lib/dashboardConfig";
import { memberNavItems } from "../src/lib/memberNav";
import { ROLE_PORTALS, PARENT_ADDED, portalModuleOf } from "../src/lib/portals/modules";
import { NEW_PORTAL_ROLES, PORTALS, portalOf, SENSITIVE_ROLES } from "../src/lib/portals/portalMap";
import { demoPickerOn, samplesFor } from "../src/lib/portals/access";
import { SAMPLES } from "../src/lib/portals/samples";
import { ROLE_CODES } from "../src/lib/roles";
import { VALUE } from "../src/lib/roleValue";

const SECRET = "unit-test-secret-unit-test-secret-1234";
const signIn = (id: string, role: string) => { m.cookie = createSessionToken({ id, role }, false, Date.now(), { SESSION_SECRET: SECRET } as never).token; };
const post = (url: string, body: unknown) => new Request("http://localhost" + url, { method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify(body) });
const html = async (node: unknown) => renderToStaticMarkup(<>{(await node) as React.ReactNode}</>);
const esc = (s: string) => s.replace(/&/g, "&amp;").replace(/'/g, "&#x27;").replace(/"/g, "&quot;");
const page = async () => html(DashboardLayout({ children: await DashboardHome() }));
const section = (slug: string) => SectionPage({ params: Promise.resolve({ section: slug }) });
const verify = (id: string, role: string, status = "verified") => testDb().raw.query("insert into user_roles (user_id, role, status) values ($1, $2, $3) on conflict (user_id, role) do update set status = excluded.status", [id, role, status]);
async function member(role: string, over: Record<string, unknown> = {}, verified = true) {
  const u = await seedUser({ role, email: `${role.toLowerCase()}@example.com`, ...over });
  if (verified && (SENSITIVE_ROLES as readonly string[]).includes(role)) await verify(u.id, role);
  signIn(u.id, role);
  return u;
}

beforeEach(() => {
  vi.stubEnv("SESSION_SECRET", SECRET);
  vi.stubEnv("DEMO_MODE", ""); vi.stubEnv("VERCEL_ENV", "");
  m.cookie = undefined;
  vi.spyOn(console, "error").mockImplementation(() => undefined);
});
afterEach(() => { vi.unstubAllEnvs(); vi.restoreAllMocks(); });

describe("the ONE role -> portal map and the module config", () => {
  it("maps every role to its portal, as in the brief", () => {
    expect(PORTALS.school.roles).toEqual(["TC", "SA", "MG"]);
    expect(PORTALS.expert.roles).toEqual(["ME", "TR"]);
    expect(PORTALS.provider.roles).toEqual(["AR", "KS", "FS"]);
    expect(PORTALS.partner.roles).toEqual(["SP", "IP"]);
    expect([portalOf("PA"), portalOf("ST"), portalOf("admin"), portalOf("moderator")]).toEqual(["family", "learner", null, null]);
    expect([...SENSITIVE_ROLES].sort()).toEqual(["IP", "ME", "MG", "SA", "SP", "TC", "TR"]);
  });

  it("each new role's sidebar is its module list (as in the demo), and every 'What you get' card opens one of its modules", () => {
    const labels = (code: string) => ROLE_DASHBOARDS[code].sections.map((s) => s.label);
    expect(labels("TC")).toEqual(["My classes", "Lab kits", "Lesson plans", "Mentors & trainers", "Teacher training", "Competitions"]);
    expect(labels("SA")).toEqual(["Register & invite", "Teachers & students", "Lab use & results", "Partners & sponsors", "School profile", "Progress reports"]);
    expect(labels("MG")).toEqual(["Schools & districts", "Idle labs", "Programme partners & CSR", "Reports"]);
    expect(labels("ME")).toEqual(["Requests", "My slots & limits", "Sessions", "My learners", "Recognition & ratings"]);
    expect(labels("TR")).toEqual(["My courses", "School enquiries", "Demand by district & subject", "Ratings"]);
    expect(labels("AR")).toEqual(["My craft profile", "Maker teams", "Heritage-tech projects", "Products & buyers", "Challenges & awards"]);
    expect(labels("KS")).toEqual(["Catalogue", "Kits ↔ projects", "Demand from schools", "Enquiries & orders", "Ratings & fault reports", "Kit-sharing programmes"]);
    expect(labels("FS")).toEqual(["Services & machines", "Requests & orders", "Booking calendar", "Ratings & award"]);
    expect(labels("SP")).toEqual(["Focus & regions", "Funding needs", "My funded items", "Outcomes & impact reports", "Events & visibility"]);
    expect(labels("IP")).toEqual(["Skills you need", "Talent by skill", "Problem statements", "Internships", "School outreach", "Shortlist"]);
    for (const code of NEW_PORTAL_ROLES) {
      const p = ROLE_PORTALS[code];
      expect(p.getsTarget.length, code).toBe(VALUE[code][1].length);
      for (const t of p.getsTarget) expect(portalModuleOf(code, t), `${code} -> ${t}`).not.toBeNull();
      expect(VALUE[code][2].length, code).toBeGreaterThan(0); // "Your first month"
      for (const mod of p.modules) expect(SAMPLES[code].modules[mod.slug], `${code}/${mod.slug} sample`).toBeTruthy();
      for (const mod of p.modules) expect(mod.empty, `${code}/${mod.slug}`).not.toMatch(/tables?|migration|_|proposed/i); // plain words only
    }
  });

  it("the Parent keeps its four earlier sections first, then the added Verified activities and Certificates", () => {
    expect(ROLE_DASHBOARDS.PA.sections.map((s) => s.slug)).toEqual(["children", "events", "courses", "consent", ...PARENT_ADDED.map((x) => x.slug)]);
  });

  it("the shared items keep their order; Contribute is added at the end for the role portals only, never for the Student", () => {
    const tail = ["Sectors", "My Contributions", "Notifications", "Profile & settings"];
    expect(memberNavItems(ROLE_DASHBOARDS.ST).map((n) => n.label).slice(-4)).toEqual(tail);
    for (const code of ["PA", ...NEW_PORTAL_ROLES]) expect(memberNavItems(ROLE_DASHBOARDS[code]).map((n) => n.label).slice(-5), code).toEqual([...tail, "Contribute"]);
    expect(memberNavItems(ROLE_DASHBOARDS.TC, { limited: true }).map((n) => n.label)).toEqual(["Home", ...tail, "Contribute"]);
  });

  it("after sign-in: the role portals go to /dashboard; Student and Admin keep the website", () => {
    for (const code of ["PA", "TC", "SA", "MG", "ME", "TR", "AR", "KS", "FS", "SP", "IP"]) expect(destinationFor(code), code).toBe("/dashboard");
    for (const code of ["ST", "admin", "moderator", "XX"]) expect(destinationFor(code, { SITE_URL: "https://site.example/" } as never), code).toBe("https://site.example/");
  });
});

describe.each(NEW_PORTAL_ROLES)("the %s portal", (code) => {
  const dash = ROLE_DASHBOARDS[code];
  it("Home: welcome, tagline, four summary cards, two panels, Your first month, What you get; the shared shell", async () => {
    await member(code);
    const out = await page();
    expect(out).toContain("Welcome, Asha");
    expect(out).toContain(esc(VALUE[code][0]));
    for (const t of ROLE_PORTALS[code].tiles) expect(out).toContain(`<span>${esc(t)}</span>`);
    expect((out.match(/class="rvp-pn"/g) ?? []).length).toBe(4);
    for (const m1 of VALUE[code][2]) expect(out).toContain(esc(m1));
    for (const [i, g] of VALUE[code][1].entries()) expect(out).toContain(`href="/dashboard/${ROLE_PORTALS[code].getsTarget[i]}">${esc(g)}`);
    for (const s of dash.sections) expect(out).toContain(`>${esc(s.label)}</a>`);
    expect(out).toContain(">Contribute</a>");
    expect(out).toMatch(/>My Contributions<span class="rvp-cnt"><span class="rvp-sr">\(<\/span>0<span class="rvp-sr"> items\)<\/span><\/span><\/a>/); // the count
    expect(out).toContain(">View website</a>");
    expect(out).toContain(esc(PORTALS[portalOf(code)!].label));
    expect(out).not.toContain("Sample data"); // a real account never sees sample data
    expect(out).toContain("No data yet");
  });

  it("every module opens with a plain empty state for a real account; another role's module sends you back to your portal", async () => {
    await member(code);
    for (const s of dash.sections) {
      const out = await html(section(s.slug));
      expect(out, s.slug).toContain(`<h1>${esc(s.label)}</h1>`);
      expect(out).toContain("Nothing here yet");
      expect(out).not.toContain(esc(s.needs)); // never developer notes or table names
    }
    const foreign = ROLE_CODES.filter((c) => c !== code).flatMap((c) => ROLE_DASHBOARDS[c].sections.map((s) => s.slug))
      .find((slug) => !dash.sections.some((s) => s.slug === slug) && !ROLE_PORTALS[code].aliases?.[slug]);
    await expect(section(foreign!)).rejects.toThrow("REDIRECT:/dashboard");
    await expect(section("no-such-module")).rejects.toThrow("NOT_FOUND");
  });

  it("a demo account (reserved demo domain) on a development copy sees the demo's sample data, labelled", async () => {
    vi.stubEnv("NODE_ENV", "development");
    await member(code, { email: `portal.x@demo.robovalley.test` });
    const out = await page();
    expect(out).toContain("Sample data");
    for (const [n] of SAMPLES[code].home!.kpis) expect(out).toContain(esc(n));
    const mod = dash.sections[0];
    expect(await html(section(mod.slug))).toContain("Sample page: the buttons are not connected yet.");
  });
});

describe("pending verification (sensitive roles)", () => {
  it("a Teacher not yet approved sees the limited Home, only the shared items, and no module page", async () => {
    await member("TC", {}, false);
    const out = await page();
    expect(out).toContain("Your account is being checked");
    expect(out).not.toContain(">My classes</a>");
    for (const l of ["Sectors", "My Contributions", "Notifications", "Profile &amp; settings", "Contribute"]) expect(out).toContain(`>${l}</a>`);
    await expect(section("classes")).rejects.toThrow("REDIRECT:/dashboard");
  });

  it("the Admin approves it in Role verification, and the full portal opens", async () => {
    const t = await member("TC", {}, false);
    const admin = await seedUser({ email: "boss@example.com", role: "admin" });
    signIn(t.id, "TC");
    expect((await decideRoute(post("/api/admin/role-verification", { userId: t.id, role: "TC", action: "approve" }))).status).toBe(403); // not an admin
    signIn(admin.id, "admin");
    const q = await (await queueRoute(new Request("http://localhost/api/admin/role-verification"))).json();
    expect(q.rows.map((r: { name: string; role: string }) => `${r.name}/${r.role}`)).toEqual(["Asha Rao/TC"]);
    expect(await html(RoleVerificationPage())).toContain("Asha Rao");
    expect((await decideRoute(post("/api/admin/role-verification", { userId: "999999", role: "TC", action: "approve" }))).status).toBe(404); // unknown person
    expect((await decideRoute(post("/api/admin/role-verification", { userId: t.id, role: "SA", action: "approve" }))).status).toBe(404); // a role they do not hold
    const ok = await decideRoute(post("/api/admin/role-verification", { userId: t.id, role: "TC", action: "approve" }));
    expect(ok.status).toBe(200);
    expect((await testDb().raw.query("select action from audit_log where target_type = 'user'")).rows.map((r: any) => r.action)).toEqual(["role_verified"]);
    signIn(t.id, "TC");
    expect(await page()).toContain(">My classes</a>");
  });

  it("non-sensitive roles never wait: Artisan, Kit maker and 3D printing open in full", async () => {
    for (const code of ["AR", "KS", "FS"]) {
      await testDb().raw.query("delete from users");
      await member(code, {}, false);
      expect(await page(), code).toContain("Welcome, Asha");
    }
  });
});

describe("more than one role: the switcher", () => {
  it("shows the switcher only to a person with two roles, switches, and refuses a role that is not theirs", async () => {
    const u = await member("TC");
    expect(await page()).not.toContain("rvp-switch");
    await testDb().raw.query("insert into user_roles (user_id, role, status) values ($1, 'PA', 'verified')", [u.id]);
    expect(await page()).toContain("rvp-switch");
    expect((await switchRoute(post("/api/portal/role", { role: "SP" }))).status).toBe(403); // not theirs: nothing written
    expect((await switchRoute(post("/api/portal/role", { role: "PA" }))).status).toBe(200);
    const out = await page();
    expect(out).toContain(">My child</a>"); // the Family portal: the last role used is remembered
    expect(out).not.toContain(">My classes</a>");
    expect(out).toContain("You are using your second role"); // a clean Home: not the main role's account and profile questions
    expect(out).not.toContain("School UDISE or ATL code");
    expect(out).toContain("rvp-switch"); // and the switcher is still there, to switch back
    expect(await html(section("classes"))).toContain("Access denied"); // the Family portal keeps its earlier answer for another role's page
    expect((await switchRoute(post("/api/portal/role", { role: "TC" }))).status).toBe(200);
    expect(await page()).toContain(">My classes</a>"); // back on the main role
    m.cookie = undefined;
    expect((await switchRoute(post("/api/portal/role", { role: "TC" }))).status).toBe(401);
  });
});

describe("Your first month", () => {
  it("ticks are saved per person and role; another role's checklist or a missing line is refused", async () => {
    await member("TC");
    expect((await checklistRoute(post("/api/portal/checklist", { role: "TC", item: 1, done: true }))).status).toBe(200);
    expect(await page()).toContain("1 of 3 done");
    expect((await checklistRoute(post("/api/portal/checklist", { role: "SA", item: 0, done: true }))).status).toBe(403);
    expect((await checklistRoute(post("/api/portal/checklist", { role: "TC", item: 9, done: true }))).status).toBe(404);
    expect((await checklistRoute(post("/api/portal/checklist", { role: "TC", item: 1, done: false }))).status).toBe(200);
    expect(await page()).toContain("0 of 3 done");
  });
});

describe("the Student's portal is unchanged until phase 6", () => {
  it("no Contribute item, no View website, no portal name, no role switcher", async () => {
    await member("ST");
    const out = await page();
    expect(out).not.toContain(">Contribute</a>");
    expect(out).not.toContain("View website");
    expect(out).not.toContain("rvp-");
    expect(out).toContain(">Projects</a>");
  });
});

describe("sample data and the demo account picker are never on production", () => {
  it("samplesFor: only demo-domain accounts, never on Vercel Production, only on a dev server or with DEMO_MODE", () => {
    const demo = { email: "portal.teacher@demo.robovalley.test" };
    expect(samplesFor(demo, { NODE_ENV: "development" } as never)).toBe(true);
    expect(samplesFor(demo, { NODE_ENV: "production" } as never)).toBe(false);
    expect(samplesFor(demo, { NODE_ENV: "production", DEMO_MODE: "1", VERCEL_ENV: "preview" } as never)).toBe(true);
    expect(samplesFor(demo, { NODE_ENV: "production", DEMO_MODE: "1", VERCEL_ENV: "production" } as never)).toBe(false);
    expect(samplesFor({ email: "asha@example.com" }, { NODE_ENV: "development", DEMO_MODE: "1" } as never)).toBe(false);
  });

  it("demoPickerOn: DEMO_MODE=1 on a dev server or a Vercel preview only; never a production build", () => {
    expect(demoPickerOn({ NODE_ENV: "development" } as never)).toBe(false);
    expect(demoPickerOn({ NODE_ENV: "development", DEMO_MODE: "1" } as never)).toBe(true);
    expect(demoPickerOn({ NODE_ENV: "production", DEMO_MODE: "1" } as never)).toBe(false);
    expect(demoPickerOn({ NODE_ENV: "production", DEMO_MODE: "1", VERCEL_ENV: "preview" } as never)).toBe(true);
    expect(demoPickerOn({ NODE_ENV: "production", DEMO_MODE: "1", VERCEL_ENV: "production" } as never)).toBe(false);
  });

  it("the picker's sign-in answers 404 when off, and never signs in an account outside the demo domain", async () => {
    const real = await seedUser({ email: "asha@example.com", role: "PA" });
    const form = (id: string) => { const f = new FormData(); f.set("id", id); return new Request("http://localhost/api/demo/sign-in", { method: "POST", body: f }); };
    vi.stubEnv("NODE_ENV", "production"); vi.stubEnv("DEMO_MODE", "1");
    expect((await demoSignIn(form(real.id))).status).toBe(404); // a production build: does not exist
    vi.stubEnv("NODE_ENV", "development");
    expect((await demoSignIn(form(real.id))).status).toBe(404); // a real account: refused
    const d = await seedUser({ email: "portal.teacher@demo.robovalley.test", role: "TC" });
    const ok = await demoSignIn(form(d.id));
    expect(ok.status).toBe(303);
    expect(ok.headers.get("location")).toBe("http://localhost/dashboard");
  });
});
