// Regression for "Sectors could not be loaded. Please reload the page." in the current Contribute form (29-11-2026). The form's sector
// list (GET /api/contributions/sectors) on databases built migration by migration through the runner's own applyFile
// (helpers/migratedClone):
//   * it must load on ANY database that has migration 012, whatever the newer migrations: the code deployed with 030 and 031 needs
//     nothing from them for this list (the same answer on 029 and on 031);
//   * it must fail LOUDLY on a database without 012: 503 NOT_SET_UP (which the form names since rv-contribution-v2 0.1.15), never
//     cached, and one server log line naming the missing table;
//   * the schema check that names what is missing (the read-only status behind `npm run db:migrate -- --status`, the start-up log
//     line and the admin banner): on a 029 database it finds 030 and 031 missing; on 031 nothing. Settings no longer shows it.
// In-process databases only; nothing here can reach a real server.
import { renderToStaticMarkup } from "react-dom/server";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { createSessionToken } from "../src/lib/session";
import { setPool } from "./helpers/currentPool";
import { migratedClone } from "./helpers/migratedClone";

const m = vi.hoisted(() => ({ cookie: undefined as string | undefined }));
vi.mock("../src/lib/db", async () => { const c = await import("./helpers/currentPool"); return { get pool() { return c.getPool(); } }; });
vi.mock("next/headers", () => ({ cookies: async () => ({ get: (n: string) => (n === "rv_session" && m.cookie ? { name: n, value: m.cookie } : undefined) }) }));
vi.mock("next/navigation", () => ({ redirect: (to: string) => { throw new Error("REDIRECT:" + to); }, useRouter: () => ({ push: vi.fn(), replace: vi.fn(), refresh: vi.fn() }) }));

import { GET } from "../src/app/api/contributions/sectors/route";
import SettingsPage from "../src/app/admin/settings/page";

const SECRET = "unit-test-secret-unit-test-secret-1234";
type Pg = Awaited<ReturnType<typeof migratedClone>>["pg"];
const upTo = (last: string) => migratedClone((id) => id <= last);
const get = async (pg: Pg) => {
  setPool(pg);
  const r = await GET(new Request("http://localhost/api/contributions/sectors", { headers: { "x-forwarded-for": "7.7.7.7" } }));
  return { status: r.status, cache: r.headers.get("cache-control"), body: await r.json() };
};
const one = async (pg: Pg, sql: string, p: unknown[] = []) => ((await pg.query(sql, p)).rows[0] ?? {}) as Record<string, unknown>;
/** The same data on every level that has the tables: a second sector, one published contribution, and robot types from 024 on. */
async function fill(pg: Pg, robots: boolean) {
  await pg.query("INSERT INTO sectors (slug, name, sort_order) VALUES ('education', 'Education', 20) ON CONFLICT (slug) DO NOTHING");
  const user = (await one(pg, "INSERT INTO users (full_name, email, mobile, role, password_hash) VALUES ('Asha Rao', 'asha@example.com', '9876543210', 'ST', 'x') RETURNING id")).id;
  const c = (await one(pg, "INSERT INTO contributions (user_id, type, title, body) VALUES ($1, 'problem', 'Weekend robotics club', 'A free weekend club where students build robots.') RETURNING id", [user])).id;
  await pg.query("INSERT INTO contribution_scopes (contribution_id, sector_id) SELECT $1, id FROM sectors WHERE slug = 'education'", [c]);
  await pg.query("UPDATE contributions SET status = 'published', submitted_at = now(), published_at = now() WHERE id = $1", [c]);
  if (robots) await pg.query("INSERT INTO sector_robot_types (sector_id, slug, name, sort_order) SELECT id, 'classroom-kits', 'Classroom kits', 10 FROM sectors WHERE slug = 'education'");
}

beforeEach(() => { vi.stubEnv("SESSION_SECRET", SECRET); vi.spyOn(console, "error").mockImplementation(() => undefined); });
afterEach(() => { vi.unstubAllEnvs(); vi.restoreAllMocks(); m.cookie = undefined; });

describe("the sector list of the current Contribute form, on databases at different migration levels", () => {
  it("without migration 012: 503 NOT_SET_UP, never cached, and the server log names the missing table (never data)", async () => {
    const { pg } = await upTo("011");
    const a = await get(pg);
    expect([a.status, a.body.success, a.body.error, a.cache]).toEqual([503, false, "NOT_SET_UP", "no-store"]);
    const logged = vi.mocked(console.error).mock.calls.map((c) => String(c[0]));
    expect(logged).toEqual(['contribute sectors: database error 42P01 (relation "sectors" does not exist)']);
    await pg.close();
  });

  it("with 012 but before 016 seeds the first sector: an answer with no sectors (200, empty), which the form tells apart from a failure", async () => {
    const { pg } = await upTo("015");
    const a = await get(pg);
    expect([a.status, a.body.success, a.body.sectors]).toEqual([200, true, []]);
    await pg.close();
  });

  it("the code deployed with 030 and 031 needs nothing from them: on a 029 database the list is complete, and identical on 031", async () => {
    const old = await upTo("029"), now = await upTo("031");
    await fill(old.pg, true); await fill(now.pg, true);
    const a = await get(old.pg), b = await get(now.pg);
    expect(a.status).toBe(200);
    expect(a.body.sectors.map((s: { name: string }) => s.name)).toEqual(["Agriculture & Dairy", "Education"]); // 016's sector, then ours
    expect(a.body.sectors[1]).toMatchObject({ slug: "education", contributions: 1, robots: [{ slug: "classroom-kits", name: "Classroom kits" }] });
    expect(b).toEqual(a); // same status, headers we check and body: 030 and 031 change nothing in this list
    expect(vi.mocked(console.error)).not.toHaveBeenCalled();
    await old.pg.close(); await now.pg.close();
  });

  it("an archived sector (030) is switched off, so it leaves the list like any switched-off sector", async () => {
    const { pg } = await upTo("031");
    await fill(pg, true);
    await pg.query("UPDATE sectors SET is_active = false, archived_at = now() WHERE slug = 'education'");
    expect((await get(pg)).body.sectors.map((s: { slug: string }) => s.slug)).toEqual(["agriculture-dairy"]);
    await pg.close();
  });
});

describe("the schema check that names what is missing (the read-only status: --status, the start-up log, the plain banner)", () => {
  const asAdmin = async (pg: Pg) => {
    setPool(pg);
    const id = String((await one(pg, "INSERT INTO users (full_name, email, mobile, role, password_hash, email_verification) VALUES ('The Boss', 'boss@example.com', '9876543210', 'admin', 'x', 'email') RETURNING id")).id);
    m.cookie = createSessionToken({ id, role: "admin" }, false, Date.now(), { SESSION_SECRET: SECRET } as never).token;
    return renderToStaticMarkup((await SettingsPage())!);
  };
  it("on a 029 database it finds 030 to 034 and 036 missing (and what they enable); Settings shows no developer block", async () => {
    const { pg } = await upTo("029");
    const { migrationStatus, pending } = await import("../scripts/migration-status.mjs");
    const rows = (await migrationStatus((sql: string) => pg.query(sql))) as { id: string; status: string; feature: string }[];
    expect((pending(rows) as { id: string }[]).map((r) => r.id)).toEqual(["030", "031", "032", "033", "034", "036"]);
    expect(rows.filter((r) => r.status === "applied")).toHaveLength(29);
    expect(rows.find((r) => r.id === "030")!.feature).toContain("moderators per sector and the Audit Log");
    const h = await asAdmin(pg);
    expect(h).not.toMatch(/For the developer|--only|--status|>Missing<|>Applied</);
    expect(h).not.toMatch(/relation|syntax error|SELECT |pg_/i);
    await pg.close();
  });
  it("on a 031 database only the later 032 to 034 and 036 are missing; with every migration nothing is", async () => {
    const { pg } = await upTo("031");
    const { migrationStatus, pending } = await import("../scripts/migration-status.mjs");
    expect((pending(await migrationStatus((sql: string) => pg.query(sql))) as { id: string }[]).map((r) => r.id)).toEqual(["032", "033", "034", "036"]);
    await pg.close();
    const all = await upTo("999");
    expect(pending(await migrationStatus((sql: string) => all.pg.query(sql)))).toEqual([]);
    await all.pg.close();
  });
});
