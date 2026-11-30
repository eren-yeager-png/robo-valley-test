// scripts/live-db-check.mjs: before migrations are applied to a database that is not on this computer, it asks the LIVE app whether
// that is its database (the root cause of "missing" migrations: they were applied to another Neon branch). The app counts each public
// request in the database it writes to; the check sends a few and looks for them here. In-process database and a fake app: nothing
// real is contacted.
import { describe, expect, it } from "vitest";
import { checkLiveDatabase } from "../scripts/live-db-check.mjs";
import { migratedClone } from "./helpers/migratedClone";

const APP = "https://app.example.test";
const noWait = async () => undefined;

async function withData() {
  const { pg } = await migratedClone();
  const db = { query: (sql: string, params?: unknown[]) => pg.query(sql, params) as never };
  const user = Number(((await pg.query("insert into users (full_name, email, role, password_hash) values ('A', 'a@example.com', 'admin', 'x') returning id")).rows[0] as { id: number }).id);
  await pg.query("insert into service_datasets (original_filename, file_sha256, row_count, status, uploaded_by, category, uploaded_at) values ('labs.xlsx', repeat('a', 64), 12, 'active', $1, 'atl-labs', '2026-11-20T10:00:00Z')", [user]);
  return { pg, db };
}
/** A fake app that answers the public categories list; `writesTo` is the database it counts its requests in (or none). */
const app = (writesTo: { query: (s: string, p?: unknown[]) => Promise<unknown> } | null, categories: unknown[]) => {
  const seen: string[] = [];
  const fetchFn = async (url: string) => {
    seen.push(url);
    if (writesTo) await writesTo.query("insert into api_rate_limits (key, window_start, hits) values ('categories:abc', date_trunc('minute', now()), 1) on conflict (key, window_start) do update set hits = api_rate_limits.hits + 1");
    return { ok: true, json: async () => ({ success: true, categories }) } as Response;
  };
  return { fetchFn: fetchFn as never, seen };
};
const LIVE = [{ slug: "atl-labs", active: true, count: 12, uploadedAt: "2026-11-20T10:00:00.000Z" }, { slug: "stem-labs", active: false, count: 0, uploadedAt: null }];

describe("is this the database the live app uses?", () => {
  it("confirmed when the app's requests are counted here (and the public data matches); each request has its own address, so no cache answers it", async () => {
    const { pg, db } = await withData();
    const a = app(db, LIVE);
    const r = await checkLiveDatabase({ db, fetchFn: a.fetchFn, app: APP + "/", sleep: noWait });
    expect(r).toMatchObject({ verdict: "confirmed", sent: 3, fingerprint: "match" });
    expect(r.after - r.before).toBe(3);
    expect(new Set(a.seen).size).toBe(3);
    expect(a.seen.every((u) => u.startsWith(`${APP}/api/services/categories?live-db-check=`))).toBe(true);
    await pg.close();
  });
  it("NOT confirmed when the app counts its requests in another database, even when that database holds the same data (a copy)", async () => {
    const { pg, db } = await withData();
    const other = await migratedClone();
    const r = await checkLiveDatabase({ db, fetchFn: app({ query: (s: string, p?: unknown[]) => other.pg.query(s, p) }, LIVE).fetchFn, app: APP, sleep: noWait });
    expect(r).toMatchObject({ verdict: "not-confirmed", fingerprint: "match" });
    expect(r.after).toBe(r.before);
    await pg.close(); await other.pg.close();
  });
  it("says when the public data differs, and refuses an address that is not an app's", async () => {
    const { pg, db } = await withData();
    const r = await checkLiveDatabase({ db, fetchFn: app(db, [{ slug: "atl-labs", active: true, count: 99, uploadedAt: "2026-11-21T10:00:00.000Z" }]).fetchFn, app: APP, sleep: noWait });
    expect(r.fingerprint).toBe("differs");
    await expect(checkLiveDatabase({ db, fetchFn: app(db, LIVE).fetchFn, app: "app.example.test/path", sleep: noWait })).rejects.toThrow(/--app must be/);
    await pg.close();
  });
  it("reads only: the script itself never writes to the database, and prints no connection string", async () => {
    const src = (await import("node:fs")).readFileSync("scripts/live-db-check.mjs", "utf8").replace(/\/\/.*$/gm, "");
    expect(src).not.toMatch(/\b(INSERT|UPDATE|DELETE|DROP|ALTER|CREATE)\b/);
    expect(src).not.toMatch(/console\.log\([^)]*DATABASE_URL/);
  });
});
