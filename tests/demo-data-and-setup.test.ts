// Demo data stays on local and preview copies, and is removed in one go; a log that is not set up never looks empty.
//   * the public Community Ideas list hides demo ideas (cw_contributions.is_demo) on the LIVE site (VERCEL_ENV=production) unless
//     DEMO_MODE=1; local and preview copies show them; a database before 029 (no column) works the same;
//   * scripts/remove-demo-data.mjs refuses like the seeds (DEMO_MODE, never production, the confirmed name, local or the exact preview
//     host) and removes the contribution demo AND the sample data, never real records;
//   * the sample seed may reach a PREVIEW copy only with DEMO_MODE=1 and its exact host, never with VERCEL_ENV=production;
//   * the Audit Log says "not set up" (setup: missing / partial) instead of an empty log when its sources' tables are missing.
// In-process databases (PGlite) only.
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { migratedClone } from "./helpers/migratedClone";
import { hideDemoIdeas, listPublic } from "../src/lib/cw/store";
import { auditLog } from "../src/lib/auditLog";
import { seedDemo } from "../scripts/seed-contribution-demo.mjs";
import { assertSafeTarget, seed as seedSample } from "../scripts/seed-sample-data.mjs";
import { assertRemovalTarget, removeDemoData } from "../scripts/remove-demo-data.mjs";

const wrap = (pg: any) => ({ query: async (sql: string, params?: unknown[]) => { const r = await pg.query(sql, params); return { rows: r.rows as any[], rowCount: r.affectedRows ?? r.rows.length }; } });
const count = async (pg: any, sql: string) => Number(((await pg.query(sql)).rows[0] as any).n);
const LIVE = { VERCEL_ENV: "production" } as unknown as NodeJS.ProcessEnv;
beforeEach(() => { vi.spyOn(console, "error").mockImplementation(() => {}); vi.spyOn(console, "log").mockImplementation(() => {}); });
afterEach(() => { vi.restoreAllMocks(); });

describe("demo ideas never reach the public of the live site", () => {
  it("hidden while VERCEL_ENV is production (unless DEMO_MODE=1); shown on local and preview copies", async () => {
    const { pg } = await migratedClone();
    await seedDemo(wrap(pg)); // two of the demo ideas are Published
    expect(await listPublic(wrap(pg) as never, {} as NodeJS.ProcessEnv)).toHaveLength(2);
    expect(await listPublic(wrap(pg) as never, { VERCEL_ENV: "preview" } as unknown as NodeJS.ProcessEnv)).toHaveLength(2);
    expect(await listPublic(wrap(pg) as never, LIVE)).toHaveLength(0);
    expect(await listPublic(wrap(pg) as never, { VERCEL_ENV: "production", DEMO_MODE: "1" } as unknown as NodeJS.ProcessEnv)).toHaveLength(2);
    expect([hideDemoIdeas(LIVE), hideDemoIdeas({} as NodeJS.ProcessEnv)]).toEqual([true, false]);
    await pg.close();
  });
  it("a database before migration 029 (no is_demo column) answers the same way, without an error", async () => {
    const { pg } = await migratedClone((id) => id <= "028");
    await expect(listPublic(wrap(pg) as never, LIVE)).resolves.toEqual([]);
    await pg.close();
  });
});

describe("one removal script for all demo and sample data (scripts/remove-demo-data.mjs)", () => {
  const LOCAL = "postgresql://u:p@127.0.0.1:5432/rv_demo";
  const env = (over: Record<string, string> = {}) => ({ DEMO_MODE: "1", NODE_ENV: "development", ...over }) as unknown as NodeJS.ProcessEnv;
  it("refuses exactly like the seeds: no DEMO_MODE, production, the wrong name, a database that is not local (unless the exact preview host)", () => {
    expect(() => assertRemovalTarget({ url: LOCAL, expectDb: "rv_demo", env: env({ DEMO_MODE: "" }) })).toThrow(/DEMO_MODE=1 is not set/);
    expect(() => assertRemovalTarget({ url: LOCAL, expectDb: "rv_demo", env: env({ VERCEL_ENV: "production" }) })).toThrow(/production/);
    expect(() => assertRemovalTarget({ url: LOCAL, expectDb: "neondb", env: env() })).toThrow(/you confirmed "neondb"/);
    const remote = "postgresql://u:p@ep-example-123.region.aws.example.net/neondb";
    expect(() => assertRemovalTarget({ url: remote, expectDb: "neondb", env: env() })).toThrow(/not on this computer/);
    expect(assertRemovalTarget({ url: remote, expectDb: "neondb", previewHost: "ep-example-123.region.aws.example.net", env: env() })).toBe("neondb");
    expect(assertRemovalTarget({ url: LOCAL, expectDb: "rv_demo", env: env() })).toBe("rv_demo");
  });
  it("removes the contribution demo and the sample data, and nothing real", async () => {
    const { pg } = await migratedClone();
    const db = wrap(pg);
    await pg.query("insert into users (full_name, email, role, password_hash) values ('Real Person', 'real@example.com', 'PA', 'x')");
    await seedDemo(db);
    await seedSample(db, { now: new Date("2026-03-01T12:00:00Z"), rounds: 4 });
    expect(await count(pg, "select count(*)::int n from users where email like '%@demo.robovalley.test' or email like '%@sample.robovalley.test'")).toBeGreaterThan(10);
    const r = await removeDemoData(db);
    expect(r.demo).toMatchObject({ ideas: 20, form: 12, users: 6 });
    expect(r.sample.users).toBeGreaterThan(0);
    expect(await count(pg, "select count(*)::int n from users where email like '%@demo.robovalley.test' or email like '%@sample.robovalley.test'")).toBe(0);
    expect(await count(pg, "select count(*)::int n from cw_contributions where is_demo")).toBe(0);
    expect(await count(pg, "select count(*)::int n from login_events where id >= 9000000000000")).toBe(0);
    expect(((await pg.query("select to_regclass('plugins') is null as gone")).rows[0] as any).gone).toBe(true); // no demo plugins: migration 033 removed the plugin tables
    expect(await count(pg, "select count(*)::int n from users where email = 'real@example.com'")).toBe(1);
    await pg.close();
  });
});

describe("the sample seed and a preview copy", () => {
  const remote = "postgresql://u:p@ep-example-123.region.aws.example.net/neondb";
  it("a preview copy only with DEMO_MODE=1 and its exact host; never with VERCEL_ENV=production; this computer as before", () => {
    expect(assertSafeTarget({ url: remote, expectDb: "neondb", previewHost: "ep-example-123.region.aws.example.net", env: { DEMO_MODE: "1" } as unknown as NodeJS.ProcessEnv })).toBe("neondb");
    expect(() => assertSafeTarget({ url: remote, expectDb: "neondb", previewHost: "ep-example-123.region.aws.example.net", env: {} as NodeJS.ProcessEnv })).toThrow(/not on this computer/);
    expect(() => assertSafeTarget({ url: remote, expectDb: "neondb", previewHost: "ep-other.region.aws.example.net", env: { DEMO_MODE: "1" } as unknown as NodeJS.ProcessEnv })).toThrow(/not on this computer/);
    expect(() => assertSafeTarget({ url: remote, expectDb: "neondb", previewHost: "ep-example-123.region.aws.example.net", env: { DEMO_MODE: "1", VERCEL_ENV: "production" } as unknown as NodeJS.ProcessEnv })).toThrow(/VERCEL_ENV is production/);
    expect(assertSafeTarget({ url: "postgresql://u:p@localhost/robovalley_dev", expectDb: "robovalley_dev", env: {} as NodeJS.ProcessEnv })).toBe("robovalley_dev");
  });
});

describe("the Audit Log says when it is not set up, instead of looking empty", () => {
  it("a database before 015 (none of its sources): setup missing; after 015 but before 017 and 027: partial; with 030: ok", async () => {
    const old = await migratedClone((id) => id <= "010");
    const a = await auditLog(wrap(old.pg) as never);
    expect([a.setup, a.total]).toEqual(["missing", 0]);
    expect(vi.mocked(console.error).mock.calls.map((c) => String(c[0]))).toContain("audit log: not set up on this database: idea history (027), review decisions (017-019), moderator changes (015) (docs/migrations.md)");
    await old.pg.close();
    const mid = await migratedClone((id) => id <= "016");
    expect((await auditLog(wrap(mid.pg) as never)).setup).toBe("partial");
    await mid.pg.close();
    const now = await migratedClone();
    expect((await auditLog(wrap(now.pg) as never)).setup).toBe("ok");
    await now.pg.close();
  });
});
