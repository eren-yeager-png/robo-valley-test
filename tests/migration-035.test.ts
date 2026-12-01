// Migration 035 (Role verification): two additive columns on users (role_verified_at, role_verified_by + its foreign key). Nothing
// else changes; safe to run twice; the status check reads it; the runner still runs it after 036 (which reached production first);
// deleting the verifying administrator keeps the date; the rollback refuses
// while an administrator's verification would be lost, then drops only those two columns. In-process databases only.
import { readFileSync } from "node:fs";
import { describe, expect, it } from "vitest";
import { applyFile, preflight } from "../scripts/migrate.mjs";
import { evaluate, readSnapshot } from "../scripts/migration-status.mjs";
import { migratedClone } from "./helpers/migratedClone";

const read = (p: string) => readFileSync(p, "utf8");
const UP = "db/migrations/035_role_verification.sql", DOWN = "db/rollback/035_down.sql";
const runner = (pg: any) => ({ setExpected: (n: string) => pg.query("select set_config('rv.expected_db', $1, false)", [n]), exec: (sql: string) => pg.exec(sql) });
const one = async (pg: any, sql: string, params: unknown[] = []) => (await pg.query(sql, params)).rows[0] as any;
const statusOf = async (pg: any) => Object.fromEntries(evaluate(await readSnapshot((sql: string) => pg.query(sql) as never)).map((m: any) => [m.id, m.status]));
const tables = async (pg: any) => (await pg.query("select table_name t from information_schema.tables where table_schema = 'public' order by 1")).rows.map((r: any) => r.t);
const userCols = async (pg: any) => (await pg.query("select column_name c from information_schema.columns where table_name = 'users' order by ordinal_position")).rows.map((r: any) => r.c);

describe("migration 035: role verification", () => {
  it("is missing before, applied after; adds exactly the two users columns (no table); safe to run twice", async () => {
    const { pg, name } = await migratedClone((id) => id <= "034");
    expect((await statusOf(pg))["035"]).toBe("missing");
    const beforeTables = await tables(pg);
    const beforeCols = await userCols(pg);
    await pg.query("insert into users (full_name, email, role, password_hash) values ('Asha Rao', 'asha@example.com', 'TC', 'x')");
    await applyFile(runner(pg), name, read(UP));
    await applyFile(runner(pg), name, read(UP)); // twice: no error, no change
    expect((await statusOf(pg))["035"]).toBe("applied");
    expect(await tables(pg)).toEqual(beforeTables);
    expect((await userCols(pg)).filter((c: string) => !beforeCols.includes(c))).toEqual(["role_verified_at", "role_verified_by"]);
    expect(await one(pg, "select role, role_verified_at from users")).toEqual({ role: "TC", role_verified_at: null }); // nobody is verified by the migration
    await pg.close();
  });

  it("036 reached the live database first: the runner still runs 035 after it (no gap refusal), then everything reads applied", async () => {
    const { pg, name } = await migratedClone((id) => id !== "035"); // like production: 036 (three sectors) is applied, 035 is not
    const query = (sql: string) => pg.query(sql) as Promise<{ rows: any[] }>;
    expect((await statusOf(pg))["036"]).toBe("applied");
    expect((await statusOf(pg))["035"]).toBe("missing");
    // the runner's own decisions: `--only 035 --apply` and a plain `--apply` run both run 035; 036 is already there and is skipped
    expect((await preflight(query, "035_role_verification.sql", { only: true, expectDb: name })).action).toBe("run");
    expect((await preflight(query, "035_role_verification.sql", {})).action).toBe("run");
    expect((await preflight(query, "036_website_sectors.sql", {})).action).toBe("skip");
    await applyFile(runner(pg), name, read(UP));
    expect(Object.values(await statusOf(pg)).every((s) => s === "applied")).toBe(true);
    await pg.close();
  });

  it("the verifying administrator's account can go; the verification date stays", async () => {
    const { pg } = await migratedClone();
    const admin = Number((await one(pg, "insert into users (full_name, email, role, password_hash) values ('Boss', 'boss@example.com', 'admin', 'x') returning id")).id);
    const t = Number((await one(pg, "insert into users (full_name, email, role, password_hash) values ('Asha Rao', 'asha@example.com', 'TC', 'x') returning id")).id);
    await pg.query("update users set role_verified_at = now(), role_verified_by = $2 where id = $1", [t, admin]);
    await pg.query("delete from users where id = $1", [admin]);
    const row = await one(pg, "select role_verified_at, role_verified_by from users where id = $1", [t]);
    expect(row.role_verified_by).toBeNull();
    expect(row.role_verified_at).not.toBeNull();
    await expect(pg.query("update users set role_verified_by = 999999 where id = $1", [t])).rejects.toThrow(/users_role_verified_by_fk/);
    await pg.close();
  });

  it("the rollback refuses while an administrator's verification would be lost, then drops only the two columns", async () => {
    const { pg, name } = await migratedClone();
    const admin = Number((await one(pg, "insert into users (full_name, email, role, password_hash) values ('Boss', 'boss@example.com', 'admin', 'x') returning id")).id);
    await pg.query("insert into users (full_name, email, role, password_hash, role_verified_at, role_verified_by) values ('Asha Rao', 'asha@example.com', 'TC', 'x', now(), $1)", [admin]);
    const before = await userCols(pg);
    await expect(applyFile(runner(pg), name, read(DOWN))).rejects.toThrow(/would be lost/);
    await pg.exec("ROLLBACK").catch(() => undefined);
    expect(await userCols(pg)).toEqual(before);
    await pg.query("select set_config('rv.allow_role_data_loss', 'yes', false)");
    await applyFile(runner(pg), name, read(DOWN));
    expect(await userCols(pg)).toEqual(before.filter((c: string) => !["role_verified_at", "role_verified_by"].includes(c)));
    expect((await statusOf(pg))["035"]).toBe("missing");
    expect(Number((await one(pg, "select count(*)::int n from users")).n)).toBe(2); // no row is touched
    await pg.close();
  });
});
