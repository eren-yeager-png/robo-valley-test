// The role portals: the ONE role -> portal map and after-sign-in route map, every role's EXISTING sections and pages kept exactly as on
// main with the portal's additions after them ("View website", the portal's name, Contribute, the count beside My Contributions, "Your
// first month" and "What you get" at the end of Home), Role verification (the minimal gate: the "being checked" Home until an
// administrator approves), the landing page never bounced to a dashboard after sign-in, and the Student's additions (phase 6).
// Real SQL on the in-process database with every migration (035 included); no real database.
import { readFileSync } from "node:fs";
import { renderToStaticMarkup } from "react-dom/server";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { seedUser, testDb } from "./helpers";
import { createSessionToken, destinationFor } from "../src/lib/session";

const m = vi.hoisted(() => ({ cookie: undefined as string | undefined }));
vi.mock("../src/lib/db", async () => { const c = await import("./helpers/currentPool"); return { get pool() { return c.getPool(); } }; });
vi.mock("next/headers", () => ({
  cookies: async () => ({ get: (n: string) => (n === "rv_session" && m.cookie ? { name: n, value: m.cookie } : undefined) }),
  headers: async () => new Headers({ host: "app.example.test" }),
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
import LoginPage from "../src/app/login/page";
import RoleVerificationPage from "../src/app/admin/role-verification/page";
import { GET as queueRoute, POST as approveRoute } from "../src/app/api/admin/role-verification/route";
import { ROLE_DASHBOARDS, sectionOf } from "../src/lib/dashboardConfig";
import { memberNavItems } from "../src/lib/memberNav";
import { GETS_LINKS } from "../src/lib/portals/home";
import { AFTER_SIGN_IN, HOME_EXTRAS_ROLES, NEW_PORTAL_ROLES, PORTALS, portalOf, SENSITIVE_ROLES, hasPortalShell } from "../src/lib/portals/portalMap";
import { ROLE_CODES } from "../src/lib/roles";
import { VALUE } from "../src/lib/roleValue";

const SECRET = "unit-test-secret-unit-test-secret-1234";
const SITE = "https://techytree.in/";
const signIn = (id: string, role: string) => { m.cookie = createSessionToken({ id, role }, false, Date.now(), { SESSION_SECRET: SECRET } as never).token; };
const post = (url: string, body: unknown) => new Request("http://localhost" + url, { method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify(body) });
const html = async (node: unknown) => renderToStaticMarkup(<>{(await node) as React.ReactNode}</>);
const esc = (s: string) => s.replace(/&/g, "&amp;").replace(/'/g, "&#x27;").replace(/"/g, "&quot;");
const page = async () => html(DashboardLayout({ children: await DashboardHome() }));
const section = (slug: string) => SectionPage({ params: Promise.resolve({ section: slug }) });
const verify = (id: string) => testDb().raw.query("update users set role_verified_at = now() where id = $1", [id]);
async function member(role: string, verified = true, over: Record<string, unknown> = {}) {
  const u = await seedUser({ role, email: `${role.toLowerCase()}@example.com`, ...over });
  if (verified && (SENSITIVE_ROLES as readonly string[]).includes(role)) await verify(u.id);
  signIn(u.id, role);
  return u;
}

beforeEach(() => {
  vi.stubEnv("SESSION_SECRET", SECRET); vi.stubEnv("SITE_URL", ""); vi.stubEnv("DEMO_MODE", ""); vi.stubEnv("VERCEL_ENV", "");
  m.cookie = undefined;
  vi.spyOn(console, "error").mockImplementation(() => undefined);
});
afterEach(() => { vi.unstubAllEnvs(); vi.restoreAllMocks(); });

describe("the ONE role -> portal map and the after-sign-in route map", () => {
  it("maps every role to its portal", () => {
    expect(PORTALS.school.roles).toEqual(["TC", "SA", "MG"]);
    expect(PORTALS.expert.roles).toEqual(["ME", "TR"]);
    expect(PORTALS.provider.roles).toEqual(["AR", "KS", "FS"]);
    expect(PORTALS.partner.roles).toEqual(["SP", "IP"]);
    expect([portalOf("PA"), portalOf("ST"), portalOf("admin"), portalOf("moderator")]).toEqual(["family", "learner", null, null]);
    expect([...SENSITIVE_ROLES].sort()).toEqual(["IP", "ME", "MG", "SA", "SP", "TC", "TR"]);
  });

  it("lists every member role once in AFTER_SIGN_IN (one line each); administrators and moderators keep their landings", () => {
    expect(Object.keys(AFTER_SIGN_IN).sort()).toEqual([...ROLE_CODES].sort());
    for (const code of ["ST", "PA", "TC", "SA", "MG", "ME", "TR", "AR", "KS", "FS", "SP", "IP"]) expect(destinationFor(code), code).toBe("/dashboard");
    for (const code of ["admin", "moderator", "XX"]) expect(destinationFor(code, { SITE_URL: "https://site.example/" } as never), code).toBe("https://site.example/");
  });

  it("'What you get' opens only pages that exist: each line maps to one of the role's existing sections, or is plain text", () => {
    for (const code of HOME_EXTRAS_ROLES) {
      expect(GETS_LINKS[code]?.length, code).toBe(VALUE[code][1].length);
      for (const slug of GETS_LINKS[code]!) if (slug) expect(sectionOf(code, slug), `${code} -> ${slug}`).not.toBeNull();
    }
  });

  it("the shared items keep their order; Contribute is added after them for a portal role; a role not yet verified gets only the shared items", () => {
    const tail = ["Sectors", "My Contributions", "Notifications", "Profile & settings"];
    for (const code of ROLE_CODES) {
      const labels = memberNavItems(ROLE_DASHBOARDS[code]).map((n) => n.label);
      expect(labels.slice(0, 1 + ROLE_DASHBOARDS[code].sections.length), code).toEqual(["Home", ...ROLE_DASHBOARDS[code].sections.map((s) => s.label)]);
      expect(labels.slice(1 + ROLE_DASHBOARDS[code].sections.length), code).toEqual(hasPortalShell(code) ? [...tail, "Contribute"] : tail);
    }
    expect(memberNavItems(ROLE_DASHBOARDS.TC, { limited: true }).map((n) => n.label)).toEqual(["Home", ...tail, "Contribute"]);
  });
});

describe.each(NEW_PORTAL_ROLES)("the %s portal (verified)", (code) => {
  const dash = ROLE_DASHBOARDS[code];
  it("keeps main's Home and adds 'Your first month' and 'What you get' at the end; the shell adds its pieces", async () => {
    await member(code);
    const out = await page();
    // main's Home, unchanged
    expect(out).toContain("Welcome, Asha!");
    expect(out).toContain("Your account");
    for (const t of dash.tiles) expect(out).toContain(`<span class="cap">${esc(t)}</span>`);
    // the additions, after it
    expect(out.indexOf("Your first month")).toBeGreaterThan(out.indexOf("Your account"));
    for (const line of VALUE[code][2]) expect(out).toContain(`<li>${esc(line)}</li>`);
    VALUE[code][1].forEach((g, i) => {
      const slug = GETS_LINKS[code]![i];
      expect(out).toContain(slug ? `href="/dashboard/${slug}">${esc(g)}` : `<span>${esc(g)}</span>`);
    });
    expect(out).not.toMatch(/type="checkbox"/); // read only: nothing is saved
    // the sidebar: every existing section, then the shared items, then Contribute; the count; "View website"; the portal's name
    for (const s of dash.sections) expect(out).toContain(`>${esc(s.label)}</a>`);
    expect(out).toContain(">Contribute</a>");
    expect(out).toMatch(/>My Contributions<span class="rvp-cnt"><span class="rvp-sr">\(<\/span>0<span class="rvp-sr"> items\)<\/span><\/span><\/a>/);
    expect(out).toContain(`href="${SITE}">View website</a>`);
    expect(out).toContain(esc(PORTALS[portalOf(code)!].label));
  });

  it("every existing section still opens its existing page (the empty state main shows)", async () => {
    await member(code);
    for (const s of dash.sections) {
      const out = await html(section(s.slug));
      expect(out, s.slug).toContain(`<h1>${esc(s.label)}</h1>`);
      expect(out).toContain("Nothing to show here yet");
    }
  });
});

describe("Role verification (the minimal gate)", () => {
  it("a Teacher not verified yet sees the limited Home, only the shared items, and no section page", async () => {
    await member("TC", false);
    const out = await page();
    expect(out).toContain("Your account is being checked");
    expect(out).not.toContain(">Lesson plans</a>");
    for (const l of ["Sectors", "My Contributions", "Notifications", "Profile &amp; settings", "Contribute"]) expect(out).toContain(`>${l}</a>`);
    await expect(section("lessons")).rejects.toThrow("REDIRECT:/dashboard");
  });

  it("roles that need no check never wait: Parent, Artisan, Kit maker, 3D printing, Student", async () => {
    for (const code of ["PA", "AR", "KS", "FS", "ST"]) {
      await testDb().raw.query("delete from users");
      await member(code, false);
      expect(await page(), code).not.toContain("Your account is being checked");
    }
  });

  it("the Admin approves it in Role verification, the Audit Log records it, and the full portal opens", async () => {
    const t = await member("TC", false);
    const parent = await seedUser({ role: "PA", email: "parent@example.com" });
    const admin = await seedUser({ email: "boss@example.com", role: "admin" });
    signIn(t.id, "TC");
    expect((await approveRoute(post("/api/admin/role-verification", { userId: t.id }))).status).toBe(403); // not an admin
    signIn(admin.id, "admin");
    const q = await (await queueRoute(new Request("http://localhost/api/admin/role-verification"))).json();
    expect(q.rows.map((r: { name: string; role: string }) => `${r.name}/${r.role}`)).toEqual(["Asha Rao/TC"]);
    expect(await html(RoleVerificationPage())).toContain("Asha Rao");
    expect((await approveRoute(post("/api/admin/role-verification", { userId: "999999" }))).status).toBe(404); // unknown person
    expect((await approveRoute(post("/api/admin/role-verification", { userId: "1 or 1=1" }))).status).toBe(404); // malformed id
    expect((await approveRoute(post("/api/admin/role-verification", { userId: parent.id }))).status).toBe(404); // a role that needs no check
    expect((await approveRoute(post("/api/admin/role-verification", { userId: t.id }))).status).toBe(200);
    expect((await testDb().raw.query("select action from audit_log where target_type = 'user'")).rows.map((r: any) => r.action)).toEqual(["role_verified"]);
    signIn(t.id, "TC");
    expect(await page()).toContain(">Lesson plans</a>");
  });
});

describe("the landing page is never bounced to a dashboard after sign-in", () => {
  // one role per portal: the portal landing is the sign-in API's redirectTo only; opening the app's / or /login later goes to the
  // website exactly as on main, and the portal header's brand and "View website" both go to the website
  it.each(["ST", "PA", "TC", "ME", "AR", "SP"])("%s: an already signed-in member who opens / or /login is sent to the website, not to their portal", async (code) => {
    await member(code);
    await expect(LoginPage()).rejects.toThrow("REDIRECT:" + SITE);
    const out = await page();
    if (hasPortalShell(code)) {
      expect(out).toContain(`href="${SITE}">View website</a>`);
      expect(out).toMatch(new RegExp(`<a class="brand rvp-brand" href="${SITE.replace(/[.]/g, "\\.")}"`));
    }
  });
});

describe("phones: the new portals' sidebar row; the Parent keeps main's Menu", () => {
  // below 1024px a new portal shows its sidebar as a row instead of behind Menu (the approved "Existing – updated" row); the Parent
  // is add-only, so its Menu, drawer and header stay exactly as on main, and on phones its "View website" is in the drawer
  it("a new portal gets the row, and no second 'View website'", async () => {
    await member("TC");
    const out = await page();
    expect(out).toContain('<div class="rv dshell rvp-row">');
    expect(out).not.toContain("rvp-site-d");
  });
  it("the Parent keeps main's Menu and drawer (no row); on phones its 'View website' is in the drawer", async () => {
    await member("PA");
    const out = await page();
    expect(out).toContain('<div class="rv dshell">');
    expect(out).toContain('class="btn menu"');
    expect(out).toContain(`<p class="rvp-site-d"><a href="${SITE}">View website</a></p>`);
  });
  it("the Student keeps the Student Dashboard's Menu and drawer too (no row); on phones its 'View website' is in the drawer", async () => {
    await member("ST");
    const out = await page();
    expect(out).toContain('<div class="rv dshell">');
    expect(out).toContain('class="btn menu"');
    expect(out).toContain(`<p class="rvp-site-d"><a href="${SITE}">View website</a></p>`);
  });
  it("the stylesheet hides Menu only under .rvp-row, and the header's 'View website' on phones only where the drawer has it", () => {
    const css = readFileSync("src/app/dashboard/_portals/portals.css", "utf8").replace(/\/\*[\s\S]*?\*\//g, "");
    const hidden = [...css.matchAll(/([^{}]+)\{[^{}]*display:none/g)].flatMap((m) => m[1].split(",").map((s) => s.trim()));
    const drawer = hidden.filter((s) => /\.btn\.menu|\.dside-head|\.dscrim/.test(s));
    expect(drawer).toEqual([".rv.rvp-row .btn.menu", ".rv.rvp-row .dside-head", ".rv.rvp-row .dscrim"]);
    expect(css).not.toContain("rvp-shell");
    expect(hidden).toContain(".rv.dshell:not(.rvp-row) .dtop .rvp-site");
    // the count's screen-reader words are absolutely positioned: the badge must hold them, or in the phone row they would sit far
    // along the row, outside its scroll box, and make the whole page wider than the screen (found on a 390 px phone)
    expect(css).toMatch(/\.rv \.rvp-cnt\{position:relative;/);
    expect(css).toMatch(/\.rv \.rvp-sr\{position:absolute;/);
  });
});

describe("the Student's portal (phase 6): the portal's pieces on top of the Student Dashboard (#102)", () => {
  it("keeps every Student Dashboard section, and adds Contribute, View website, the portal's name and the Home additions", async () => {
    await member("ST");
    const out = await page();
    for (const s of ROLE_DASHBOARDS.ST.sections) expect(out).toContain(`>${esc(s.label)}</a>`);
    expect(out).toContain(">Contribute</a>");
    expect(out).toContain(`href="${SITE}">View website</a>`);
    expect(out).toContain("Learner portal");
    expect(out).toContain("Your first month");
    expect(out.indexOf("Your first month")).toBeGreaterThan(out.indexOf("Welcome, Asha!"));
    VALUE.ST[1].forEach((g, i) => expect(out).toContain(`href="/dashboard/${GETS_LINKS.ST![i]}">${esc(g)}`));
  });
});
