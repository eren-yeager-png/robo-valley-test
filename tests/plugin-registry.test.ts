// Contribution Portal, Phase C: the WordPress plugins' fields, on a real in-process database (PGlite, every migration), through the real
// routes. The website's signed sync (POST /api/plugins/sync): install, a new version, deactivate (hidden), activate (back), delete
// (archived), install again (back); a field never duplicated or taking an admin's link code or name (skipped, logged); a plugin can
// never touch a contribution. The Plugins page's routes (Admins only): the list, Disable / Enable, Uninstall; the website never switches
// back on what an Admin switched off, and WordPress's own "off" keeps the fields off when an Admin switches a plugin on.
import { createHmac } from "node:crypto";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { seedUser, testDb } from "./helpers";

vi.mock("../src/lib/db", async () => { const c = await import("./helpers/currentPool"); return { get pool() { return c.getPool(); } }; });
const who: { id: string | null; role: string } = { id: null, role: "ST" };
vi.mock("../src/lib/currentUser", () => ({
  getCurrentUser: async () => (who.id ? { id: who.id, fullName: "Arun Admin", email: "x@example.com", role: who.role, mustChangePassword: false } : null),
  firstNameOf: () => "X",
}));

import * as syncRoute from "../src/app/api/plugins/sync/route";
import * as listRoute from "../src/app/api/admin/plugins/route";
import * as pluginRoute from "../src/app/api/admin/plugins/[key]/route";
import * as formsRoute from "../src/app/api/admin/portal/sector-forms/route";
import * as fieldRoute from "../src/app/api/admin/sector-forms/[slug]/robots/[id]/route";
import { parseSnapshot } from "../src/lib/pluginRegistry";

const SECRET = "test-secret-for-the-plugin-sync-0123456789";
const q = (sql: string, p: unknown[] = []): Promise<{ rows: any[] }> => testDb().raw.query(sql, p as never) as never;
const as = (u: { id: string; role: string }) => { who.id = u.id; who.role = u.role; };
const sign = (body: string, t = Math.floor(Date.now() / 1000), secret = SECRET) => `t=${t},v1=${createHmac("sha256", secret).update(`${t}.${body}`).digest("hex")}`;
async function sync(payload: unknown, o: { signature?: string; raw?: string } = {}) {
  const body = o.raw ?? JSON.stringify(payload);
  const r = await syncRoute.POST(new Request("http://localhost/api/plugins/sync", { method: "POST", headers: { "content-type": "application/json", "x-rv-signature": o.signature ?? sign(body) }, body }));
  return { status: r.status, b: (await r.json()) as any };
}
const call = async (route: any, method: string, url: string, body?: unknown, params?: Record<string, string>) => {
  const r = await route[method](new Request("http://localhost" + url, { method, headers: body !== undefined ? { "content-type": "application/json" } : {}, ...(body !== undefined ? { body: JSON.stringify(body) } : {}) }), params ? { params: Promise.resolve(params) } : undefined);
  return { status: r.status, b: (await r.json()) as any };
};
const KIT = { key: "classroom-kit", name: "Classroom Kit", version: "1.0.0", description: "Adds robot kit fields.", fields: [
  { sector: "education", slug: "kit-finder", name: "Kit finder", description: "Find kits your school can borrow." },
  { sector: "education", slug: "tutor-robots", name: "Tutor robots (kit)" }, // the admin's field has this link code: skipped
  { sector: "nowhere", name: "Lost field" }, // no such sector: skipped
] };
const field = async (slug: string) => (await q("SELECT r.id, r.name, r.status, r.source, r.plugin_key FROM sector_robot_types r JOIN sectors s ON s.id = r.sector_id WHERE s.slug = 'education' AND r.slug = $1", [slug])).rows[0];
const state = async (slug: string) => (await q("SELECT state, note FROM plugin_fields WHERE plugin_key = 'classroom-kit' AND field_slug = $1", [slug])).rows[0];
let admin: any, mod: any, student: any, n = 0;

beforeEach(async () => {
  vi.spyOn(console, "error").mockImplementation(() => undefined);
  vi.stubEnv("RV_PLUGIN_SYNC_SECRET", SECRET);
  await q("INSERT INTO sectors (slug, name, sort_order) VALUES ('education', 'Education', 20) ON CONFLICT (slug) DO NOTHING");
  await q("INSERT INTO sector_robot_types (sector_id, slug, name, sort_order) SELECT id, 'tutor-robots', 'Tutor robots', 10 FROM sectors WHERE slug = 'education'");
  const a = await seedUser({ email: `adm${++n}@example.com`, role: "admin", fullName: "Arun Admin" });
  const m = await seedUser({ email: `mod${n}@example.com`, role: "TC", fullName: "Priya Moderator" });
  await q("UPDATE users SET is_moderator = true WHERE id = $1", [m.id]);
  const s = await seedUser({ email: `st${n}@example.com`, role: "ST", fullName: "Neha Sharma" });
  admin = { id: a.id, role: "admin" }; mod = { id: m.id, role: "TC" }; student = { id: s.id, role: "ST" };
});
afterEach(() => { vi.restoreAllMocks(); vi.unstubAllEnvs(); });

describe("the website's sync: signed, or refused", () => {
  it("no secret on the server = 503; a missing, wrong or old signature = 401; malformed = 400; nothing is changed", async () => {
    vi.stubEnv("RV_PLUGIN_SYNC_SECRET", "short");
    expect((await sync({ plugins: [KIT] })).status).toBe(503);
    vi.stubEnv("RV_PLUGIN_SYNC_SECRET", SECRET);
    const body = JSON.stringify({ plugins: [KIT] });
    expect((await sync(null, { raw: body, signature: "" })).status).toBe(401);
    expect((await sync(null, { raw: body, signature: sign(body, undefined, "another-secret-that-is-long-enough-too-0123") })).status).toBe(401);
    expect((await sync(null, { raw: body, signature: sign(body, Math.floor(Date.now() / 1000) - 600) })).status).toBe(401); // older than 5 minutes
    expect((await sync(null, { raw: body.replace("Classroom Kit", "Changed Kit"), signature: sign(body) })).status).toBe(401); // the body changed
    expect((await sync({ plugins: [{ ...KIT, key: "Bad Key" }] })).status).toBe(400);
    expect((await sync({ plugins: [KIT, KIT] })).status).toBe(400); // listed twice
    expect(Number((await q("SELECT count(*)::int n FROM plugins")).rows[0].n)).toBe(0);
  });
  it("parseSnapshot cleans names and makes a missing link code from the name", () => {
    const r = parseSnapshot({ plugins: [{ key: "k", name: "  Kit  ", fields: [{ sector: "education", name: "Kit   finder" }] }], uninstalled: ["old-one", "k"] });
    expect(r).toEqual({ snapshot: { plugins: [{ key: "k", name: "Kit", version: "", description: "", fields: [{ sector: "education", slug: "kit-finder", name: "Kit finder", description: "" }] }], uninstalled: ["old-one"] } });
    expect(parseSnapshot({ plugins: [{ key: "k", name: "<b>", fields: [] }] })).toHaveProperty("error");
  });
});

describe("what a plugin's fields go through", () => {
  it("install -> fields created (Added by plugin), a clash skipped and logged; deactivate -> hidden; activate -> back; delete -> archived; install again -> back", async () => {
    const first = await sync({ plugins: [KIT] });
    expect(first).toMatchObject({ status: 200, b: { success: true, installed: 1, created: 1, skipped: 2 } });
    expect(await field("kit-finder")).toMatchObject({ name: "Kit finder", status: "active", source: "plugin", plugin_key: "classroom-kit" });
    expect(await field("tutor-robots")).toMatchObject({ name: "Tutor robots", source: "admin" }); // the admin's field is untouched
    expect(await state("tutor-robots")).toMatchObject({ state: "skipped", note: 'The field "Tutor robots" already has the link code "tutor-robots" in this sector.' });
    // the same list again changes nothing (no duplicate)
    expect((await sync({ plugins: [KIT] })).b).toMatchObject({ installed: 0, created: 0, skipped: 0 });
    expect(Number((await q("SELECT count(*)::int n FROM sector_robot_types WHERE plugin_key = 'classroom-kit'")).rows[0].n)).toBe(1);
    // deactivated in WordPress: not in the list -> disabled, its field hidden
    expect((await sync({ plugins: [] })).b).toMatchObject({ disabled: 1 });
    expect(await field("kit-finder")).toMatchObject({ status: "hidden" });
    expect(await state("kit-finder")).toMatchObject({ state: "hidden" });
    // activated again -> back; a new version adds a field and keeps the old one
    const v2 = { ...KIT, version: "1.1.0", fields: [...KIT.fields, { sector: "education", slug: "kit-checklist", name: "Kit checklist" }] };
    expect((await sync({ plugins: [v2] })).b).toMatchObject({ enabled: 1, updated: 1, created: 1, restored: 1 });
    expect(await field("kit-finder")).toMatchObject({ status: "active" });
    expect(await field("kit-checklist")).toMatchObject({ status: "active", source: "plugin" });
    // deleted in WordPress -> uninstalled, its fields archived (never deleted)
    expect((await sync({ plugins: [], uninstalled: ["classroom-kit"] })).b).toMatchObject({ uninstalled: 1 });
    expect([(await field("kit-finder")).status, (await field("kit-checklist")).status]).toEqual(["archived", "archived"]);
    expect((await q("SELECT enabled, uninstalled_at IS NOT NULL AS gone FROM plugins WHERE plugin_key = 'classroom-kit'")).rows[0]).toEqual({ enabled: false, gone: true });
    // installed again -> back
    expect((await sync({ plugins: [v2] })).b).toMatchObject({ installed: 1, restored: 2 });
    expect([(await field("kit-finder")).status, (await field("kit-checklist")).status]).toEqual(["active", "active"]);
    const actions = (await q("SELECT action FROM audit_log WHERE target_type = 'plugin' ORDER BY id")).rows.map((r) => r.action);
    // (the field for an unknown sector is reported again with a new version and after an install, never on an identical list)
    expect(actions).toEqual(["plugin_install", "plugin_field_add", "plugin_field_skip", "plugin_field_skip", "plugin_disable", "plugin_enable", "plugin_update",
      "plugin_field_skip", "plugin_field_add", "plugin_uninstall", "plugin_install", "plugin_field_skip"]);
    expect((await q("SELECT DISTINCT actor_role FROM audit_log WHERE target_type = 'plugin'")).rows).toEqual([{ actor_role: "plugin" }]);
  });
  it("an Admin's own change wins: a field the Admin archived stays archived when the plugin comes back; a plugin's field is never deleted", async () => {
    await sync({ plugins: [KIT] });
    const f = await field("kit-finder");
    as(admin);
    expect((await call(fieldRoute, "DELETE", `/api/admin/sector-forms/education/robots/${f.id}`, undefined, { slug: "education", id: String(f.id) })).b.error).toBe("PLUGIN_MANAGED");
    expect((await call(fieldRoute, "PATCH", `/api/admin/sector-forms/education/robots/${f.id}`, { status: "archived" }, { slug: "education", id: String(f.id) })).status).toBe(200);
    await sync({ plugins: [] }); // disabled: the archived field is not touched
    await sync({ plugins: [KIT] }); // enabled again
    expect(await field("kit-finder")).toMatchObject({ status: "archived" });
    await expect(q("DELETE FROM sector_robot_types WHERE id = $1", [f.id])).rejects.toThrow(/never deleted/); // the database refuses too
  });
  it("the website never switches back on what an Admin switched off; WordPress's own off keeps the fields off when an Admin switches it on", async () => {
    await sync({ plugins: [KIT] });
    as(admin);
    const post = (body: unknown) => call(pluginRoute, "POST", "/api/admin/plugins/classroom-kit", body, { key: "classroom-kit" });
    await post({ enabled: false });
    // the website sends its list again (here a new version): still off, and the field the new version adds starts hidden
    const v2 = { ...KIT, version: "1.1.0", fields: [...KIT.fields, { sector: "education", slug: "kit-checklist", name: "Kit checklist" }] };
    expect((await sync({ plugins: [v2] })).b).toMatchObject({ enabled: 0, restored: 0, created: 1 });
    expect([(await field("kit-finder")).status, (await field("kit-checklist")).status]).toEqual(["hidden", "hidden"]);
    // deactivated and activated again in WordPress: still off (the Audit Log says why)
    await sync({ plugins: [] });
    expect((await sync({ plugins: [v2] })).b).toMatchObject({ enabled: 1, restored: 0 });
    expect((await field("kit-finder")).status).toBe("hidden");
    expect((await q("SELECT meta->>'note' AS note FROM audit_log WHERE action = 'plugin_enable' AND actor_role = 'plugin' ORDER BY id DESC LIMIT 1")).rows[0].note).toMatch(/An Admin disabled it on the Plugins page/);
    // deactivated in WordPress, then an Admin switches it on: its fields wait for WordPress
    await sync({ plugins: [] });
    expect((await post({ enabled: true })).b.message).toMatch(/deactivated in WordPress: its fields stay hidden until it is activated there/);
    expect((await field("kit-finder")).status).toBe("hidden");
    expect((await sync({ plugins: [v2] })).b).toMatchObject({ enabled: 1, restored: 2 });
    expect([(await field("kit-finder")).status, (await field("kit-checklist")).status]).toEqual(["active", "active"]);
    // uninstalled in the portal: the website never installs it back; the switch does
    await post({ action: "uninstall" });
    await sync({ plugins: [] });
    await sync({ plugins: [v2] });
    expect((await field("kit-finder")).status).toBe("archived");
    expect((await post({ enabled: true })).b.message).toMatch(/enabled: 2 fields back/);
    expect([(await field("kit-finder")).status, (await field("kit-checklist")).status]).toEqual(["active", "active"]);
    expect((await q("SELECT wp_state, admin_state, enabled FROM plugins WHERE plugin_key = 'classroom-kit'")).rows[0]).toEqual({ wp_state: "active", admin_state: "on", enabled: true });
  });
  it("a sync never touches a contribution, a decision or a role", async () => {
    const before = await q("SELECT (SELECT count(*) FROM cw_contributions) a, (SELECT count(*) FROM contributions) b, (SELECT count(*) FROM contribution_reviews) c, (SELECT string_agg(role || is_moderator::text, ',' ORDER BY id) FROM users) d");
    await sync({ plugins: [KIT] }); await sync({ plugins: [] }); await sync({ plugins: [KIT], uninstalled: [] }); await sync({ plugins: [], uninstalled: ["classroom-kit"] });
    expect((await q("SELECT (SELECT count(*) FROM cw_contributions) a, (SELECT count(*) FROM contributions) b, (SELECT count(*) FROM contribution_reviews) c, (SELECT string_agg(role || is_moderator::text, ',' ORDER BY id) FROM users) d")).rows).toEqual(before.rows);
  });
});

describe("the Plugins page (Admins only)", () => {
  it("lists every plugin with its sectors, fields and numbers; Disable and Enable; Uninstall archives and keeps contributions", async () => {
    const mark = Number((await q("SELECT coalesce(max(id), 0) AS m FROM audit_log")).rows[0].m); // the Audit Log is append-only: it keeps the earlier tests' rows
    await sync({ plugins: [KIT] });
    as(admin);
    const list = await call(listRoute, "GET", "/api/admin/plugins");
    expect(list.status).toBe(200);
    expect(list.b.syncConfigured).toBe(true);
    expect(list.b.plugins).toHaveLength(1);
    expect(list.b.plugins[0]).toMatchObject({ key: "classroom-kit", name: "Classroom Kit", version: "1.0.0", enabled: true, state: "active", wpState: "active", adminState: "on", uninstalledAt: null,
      sectors: [{ slug: "education", name: "Education" }], counts: { created: 1, skipped: 1, hidden: 0, archived: 0 } });
    expect(list.b.plugins[0].fields.map((f: any) => [f.slug, f.state, f.status])).toEqual([["kit-finder", "created", "active"], ["tutor-robots", "skipped", ""]]);
    const off = await call(pluginRoute, "POST", "/api/admin/plugins/classroom-kit", { enabled: false }, { key: "classroom-kit" });
    expect(off).toMatchObject({ status: 200 });
    expect(off.b.message).toMatch(/disabled: 1 field switched off/);
    expect(await field("kit-finder")).toMatchObject({ status: "hidden" });
    const forms = await call(formsRoute, "GET", "/api/admin/portal/sector-forms?sector=education");
    expect(forms.b.fields.find((x: any) => x.slug === "kit-finder")).toMatchObject({ source: "plugin", pluginName: "Classroom Kit", status: "hidden", deletable: false });
    expect((await call(pluginRoute, "POST", "/api/admin/plugins/classroom-kit", { enabled: true }, { key: "classroom-kit" })).status).toBe(200);
    expect(await field("kit-finder")).toMatchObject({ status: "active" });
    const un = await call(pluginRoute, "POST", "/api/admin/plugins/classroom-kit", { action: "uninstall" }, { key: "classroom-kit" });
    expect(un.b.message).toMatch(/Every contribution is kept/);
    expect(await field("kit-finder")).toMatchObject({ status: "archived" });
    expect((await call(listRoute, "GET", "/api/admin/plugins")).b.plugins[0]).toMatchObject({ enabled: false, state: "archived", adminState: "uninstalled" });
    // the switch brings an uninstalled plugin back
    expect((await call(pluginRoute, "POST", "/api/admin/plugins/classroom-kit", { enabled: true }, { key: "classroom-kit" })).b.message).toMatch(/enabled: 1 field back for members/);
    expect(await field("kit-finder")).toMatchObject({ status: "active" });
    expect((await q("SELECT action FROM audit_log WHERE target_type = 'plugin' AND actor_role = 'admin' AND id > $1 ORDER BY id", [mark])).rows.map((r) => r.action)).toEqual(["plugin_disable", "plugin_enable", "plugin_uninstall", "plugin_enable"]);
    for (const u of [mod, student]) {
      as(u);
      expect((await call(listRoute, "GET", "/api/admin/plugins")).status).toBe(403);
      expect((await call(pluginRoute, "POST", "/api/admin/plugins/classroom-kit", { enabled: false }, { key: "classroom-kit" })).status).toBe(403);
    }
  });
});
