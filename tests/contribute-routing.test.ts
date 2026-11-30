// Every "contribute" button goes through GET /contribute, which routes by role on the server: administrators to Admin > Sector Forms
// (that sector, that field), moderators to Moderation (that sector), members to the website's contribute flow exactly as before, and
// signed-out visitors to sign-in and then back to /contribute. The role comes from the session and the database, never the browser.
// In-process database with the real migrations; no real database.
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { seedUser, testDb } from "./helpers";

vi.mock("../src/lib/db", async () => { const c = await import("./helpers/currentPool"); return { get pool() { return c.getPool(); } }; });
const who: { user: { id: string; fullName: string; email: string; role: string } | null } = { user: null };
vi.mock("../src/lib/currentUser", () => ({ getCurrentUser: async () => who.user, firstNameOf: () => "Someone" }));
vi.mock("next/navigation", () => ({ redirect: (to: string) => { throw new Error("REDIRECT:" + to); }, useRouter: () => ({ refresh() {}, replace() {}, push() {} }) }));
vi.mock("next/headers", () => ({ headers: async () => new Headers({ host: "app.example.test" }), cookies: async () => ({ get: () => undefined }) }));

import { GET } from "../src/app/contribute/route";
import LoginPage from "../src/app/login/page";
import { contributeDestination, contributeRoutePath, memberForm, readContributeContext, validateContributeRoute, type ContributeRole } from "../src/lib/contributeRouting";
import { contributeRole, formConfig } from "../src/lib/contributeRedirect";
import { resolveReturnTo } from "../src/lib/session";

const SITE = "https://site.example.test/";
const ENV = { SITE_URL: SITE } as unknown as NodeJS.ProcessEnv;
const CFG = formConfig(ENV);
const ctxOf = (qs: string) => readContributeContext(new URLSearchParams(qs));
const dest = (role: ContributeRole, qs: string) => contributeDestination(role, ctxOf(qs), CFG);
const q = (sql: string, p: unknown[] = []) => testDb().raw.query(sql, p as never);
let seq = 0;
async function person(role: string, moderator = false) {
  const u = await seedUser({ email: `r${++seq}@example.com`, role, fullName: `Person${seq} Name` });
  if (moderator) await q("UPDATE users SET is_moderator = true WHERE id = $1", [u.id]);
  return { id: u.id, fullName: u.fullName, email: u.email, role };
}
const as = (p: Awaited<ReturnType<typeof person>> | null) => { who.user = p; };
const get = (qs: string) => GET(new Request(`http://app.example.test/contribute${qs ? `?${qs}` : ""}`));
const redirectOf = async (p: Promise<unknown>) => { try { await p; return null; } catch (e) { const m = /^REDIRECT:(.*)$/.exec(String((e as Error).message)); if (m) return m[1]; throw e; } };

beforeEach(() => { vi.stubEnv("SITE_URL", SITE); vi.spyOn(console, "error").mockImplementation(() => {}); who.user = null; });
afterEach(() => { vi.unstubAllEnvs(); vi.restoreAllMocks(); });

describe("the rules (pure): where each role goes", () => {
  const BUTTON = "sector=agriculture-dairy&field=drone-sprayers&resource_path=Robots%20by%20Sector%20%E2%80%BA%20Agriculture&return_to=https%3A%2F%2Fsite.example.test%2Frobots-by-sector%2Fagriculture-dairy%2F&form=https%3A%2F%2Fsite.example.test%2Fcontribute-now%2F";

  it("an administrator goes to Admin > Sector Forms on the button's sector and field; with no sector, to Sector Forms", () => {
    expect(dest("admin", BUTTON)).toBe("/admin/sector-forms?sector=agriculture-dairy&field=drone-sprayers");
    expect(dest("admin", "sector=education")).toBe("/admin/sector-forms?sector=education");
    expect(dest("admin", "")).toBe("/admin/sector-forms");
    expect(dest("admin", "field=drone-sprayers")).toBe("/admin/sector-forms"); // a field means nothing without its sector
  });
  it("an administrator's \"+ Suggest a field\" opens the sector's Suggested fields tab", () => {
    expect(dest("admin", "sector=education&kind=Suggestion")).toBe("/admin/sector-forms?sector=education&tab=suggested");
  });
  it("a moderator goes to Moderation on the button's sector (the field does not matter there); with no sector, to Moderation", () => {
    expect(dest("moderator", BUTTON)).toBe("/admin/moderation?sector=agriculture-dairy");
    expect(dest("moderator", "")).toBe("/admin/moderation");
  });
  it("a member goes to the website form the button carried, with the sector, field, resource and the way back: the flow is unchanged", () => {
    const u = new URL(dest("member", BUTTON));
    expect(u.origin + u.pathname).toBe("https://site.example.test/contribute-now/");
    expect(u.searchParams.get("sector")).toBe("agriculture-dairy");
    expect(u.searchParams.get("field")).toBe("drone-sprayers");
    expect(u.searchParams.get("resource_path")).toBe("Robots by Sector › Agriculture");
    expect(u.searchParams.get("return_to")).toBe("https://site.example.test/robots-by-sector/agriculture-dairy/");
    expect(u.searchParams.has("form")).toBe(false);
    expect(new URL(dest("member", "sector=education&kind=Suggestion&form=https%3A%2F%2Fsite.example.test%2Fshare-your-idea%2F")).toString())
      .toBe("https://site.example.test/share-your-idea/?sector=education&kind=Suggestion");
  });
  it("a member without a form address gets the configured Contribute page", () => {
    expect(dest("member", "")).toBe("https://site.example.test/contribute-now/");
  });
  it("signed out: sign in first, then back to /contribute with the same (cleaned) context, which then routes by role", () => {
    const to = dest("signed-out", BUTTON);
    expect(to.startsWith("/login?returnTo=")).toBe(true);
    const back = decodeURIComponent(to.slice("/login?returnTo=".length));
    expect(back.startsWith("/contribute?sector=agriculture-dairy&field=drone-sprayers")).toBe(true);
    expect(validateContributeRoute(back)).toBe(back); // the sign-in page accepts exactly this address
  });
});

describe("nothing outside the site can be reached through /contribute (no open redirect)", () => {
  it.each([
    ["another site", "https://evil.example.test/contribute-now/"],
    ["protocol-relative", "//evil.example.test/contribute-now/"],
    ["a page that is not a form", "https://site.example.test/wp-admin/"],
    ["credentials", "https://user:pw@site.example.test/contribute-now/"],
    ["a query on the form", "https://site.example.test/contribute-now/?x=1"],
    ["javascript:", "javascript:alert(1)"],
    ["not a URL", "contribute-now"],
  ])("a form address with %s falls back to the configured Contribute page", (_name, form) => {
    expect(memberForm(form, CFG).toString()).toBe("https://site.example.test/contribute-now/");
  });
  it("only slugs pass as sector and field; only the form's kinds pass; only http(s) addresses pass as resource or way back", () => {
    const c = ctxOf("sector=<script>&field=a b&kind=Evil&resource_url=javascript:alert(1)&return_to=ftp://x.test/");
    expect([c.sector, c.field, c.kind, c.resourceUrl, c.returnTo]).toEqual(["", "", "", "", ""]);
    expect(dest("admin", "sector=..%2F..%2Fapi")).toBe("/admin/sector-forms");
  });
  it("?sector_id= is accepted: a slug as it is, a number for the route to look up", () => {
    expect(ctxOf("sector_id=education").sector).toBe("education");
    expect(ctxOf("sector_id=12")).toMatchObject({ sector: "", sectorId: 12 });
    expect(ctxOf("sector=12")).toMatchObject({ sector: "12", sectorId: null }); // ?sector= is always a slug
  });
  it("the sign-in page accepts only exactly /contribute (rebuilt from its cleaned context), never anything else", () => {
    expect(validateContributeRoute("/contribute")).toBe("/contribute");
    expect(validateContributeRoute("/contribute?sector=education&x=1")).toBe("/contribute?sector=education");
    for (const bad of ["/contributex", "/contribute/../admin", "//contribute", "https://evil.example.test/contribute", "/contribute#x", "/contribute\\x", "/admin/users"]) {
      expect(validateContributeRoute(bad)).toBeNull();
    }
    expect(resolveReturnTo("/contribute?sector=education", ENV)).toBe("/contribute?sector=education");
    expect(resolveReturnTo("/contributex", ENV)).toBeNull();
  });
  it("a very long way back is dropped from the sign-in address, the rest is kept", () => {
    const long = `https://site.example.test/${"a".repeat(2000)}`;
    const path = contributeRoutePath(ctxOf(`sector=education&resource_url=${encodeURIComponent(long)}&return_to=${encodeURIComponent(long)}&resource_path=${"p".repeat(300)}&form=${encodeURIComponent(`https://site.example.test/${"f".repeat(1900)}`)}`));
    expect(path.length).toBeLessThanOrEqual(6000);
    expect(path).toContain("sector=education");
  });
});

describe("GET /contribute against the database: one test per role", () => {
  const qs = "sector=agriculture-dairy&field=drone-sprayers&form=https%3A%2F%2Fsite.example.test%2Fcontribute-now%2F";

  it("administrator (users.role admin) -> 303 to Admin > Sector Forms on that sector and field; never cached", async () => {
    as(await person("admin"));
    const r = await get(qs);
    expect(r.status).toBe(303);
    expect(r.headers.get("location")).toBe("/admin/sector-forms?sector=agriculture-dairy&field=drone-sprayers");
    expect(r.headers.get("cache-control")).toContain("no-store");
    expect(r.headers.get("vary")).toBe("Cookie");
  });
  it("moderator (the moderator flag, not an administrator) -> 303 to Moderation on that sector", async () => {
    as(await person("TC", true));
    const r = await get(qs);
    expect(r.status).toBe(303);
    expect(r.headers.get("location")).toBe("/admin/moderation?sector=agriculture-dairy");
  });
  it("member -> 303 to the website form with the sector and field (unchanged flow)", async () => {
    as(await person("TC"));
    const r = await get(qs);
    expect(r.status).toBe(303);
    expect(r.headers.get("location")).toBe("https://site.example.test/contribute-now/?sector=agriculture-dairy&field=drone-sprayers");
  });
  it("signed out -> 303 to sign-in with the way back to /contribute; after signing in, the sign-in page sends them there", async () => {
    as(null);
    const r = await get(qs);
    expect(r.status).toBe(303);
    const loc = r.headers.get("location")!;
    const route = `/contribute?${new URLSearchParams({ sector: "agriculture-dairy", field: "drone-sprayers", form: "https://site.example.test/contribute-now/" })}`;
    expect(loc).toBe(`/login?returnTo=${encodeURIComponent(route)}`);
    as(await person("TC", true)); // a moderator signs in: the sign-in page (already signed in) goes back to /contribute, not the portal
    const back = new URL(loc, "http://app.example.test").searchParams.get("returnTo")!;
    expect(await redirectOf(LoginPage({ searchParams: Promise.resolve({ returnTo: back }) }))).toBe(back);
  });
  it("the role is read from the database: the moderator flag taken away means member; users.role admin always means administrator", async () => {
    const m = await person("TC", true);
    expect(await contributeRole(testDb().raw as never, m)).toBe("moderator");
    await q("UPDATE users SET is_moderator = false WHERE id = $1", [m.id]);
    expect(await contributeRole(testDb().raw as never, m)).toBe("member");
    expect(await contributeRole(testDb().raw as never, await person("admin"))).toBe("admin");
    expect(await contributeRole(testDb().raw as never, null)).toBe("signed-out");
  });
  it("a database problem never blocks a member: the role lookup counts as member (the form's own reviewer check stays the fallback)", async () => {
    const failing = { query: async () => { throw Object.assign(new Error("down"), { code: "57P01" }); } };
    expect(await contributeRole(failing, { id: "5", role: "TC" })).toBe("member");
  });
  it("?sector_id=<number> is turned into the sector's slug; an unknown id is dropped", async () => {
    const id = ((await q("INSERT INTO sectors (slug, name, sort_order) VALUES ('robo-test-sector', 'Robo Test', 5) RETURNING id")).rows[0] as { id: number }).id;
    as(await person("admin"));
    expect((await get(`sector_id=${id}`)).headers.get("location")).toBe("/admin/sector-forms?sector=robo-test-sector");
    expect((await get("sector_id=999999")).headers.get("location")).toBe("/admin/sector-forms");
  });
});
