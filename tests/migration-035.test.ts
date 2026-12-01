// Migration 035 (the role portals): two additive tables, user_roles and portal_checklist. Nothing existing changes; safe to run twice;
// the status check reads it; its constraints refuse bad rows; deleting an account removes its rows; the rollback refuses while an
// administrator's decision would be lost, then drops only these two tables. In-process databases only.
import { readFileSync } from "node:fs";
import { describe, expect, it } from "vitest";
import { applyFile } from "../scripts/migrate.mjs";
import { evaluate, readSnapshot } from "../scripts/migration-status.mjs";
import { migratedClone } from "./helpers/migratedClone";

const read = (p: string) => readFileSync(p, "utf8");
const UP = "db/migrations/035_role_portals.sql", DOWN = "db/rollback/035_down.sql";
const runner = (pg: any) => ({ setExpected: (n: string) => pg.query("select set_config('rv.expected_db', $1, false)", [n]), exec: (sql: string) => pg.exec(sql) });
const one = async (pg: any, sql: string, params: unknown[] = []) => (await pg.query(sql, params)).rows[0] as any;
const statusOf = async (pg: any) => Object.fromEntries(evaluate(await readSnapshot((sql: string) => pg.query(sql) as never)).map((m: any) => [m.id, m.status]));
const exists = async (pg: any, rel: string) => (await one(pg, "select to_regclass($1) is not null as ok", [rel])).ok === true;
const tables = async (pg: any) => (await pg.query("select table_name t from information_schema.tables where table_schema = 'public' order by 1")).rows.map((r: any) => r.t);

describe("migration 035: role portals", () => {
  it("is missing before, applied after; adds exactly two tables and changes nothing else; safe to run twice", async () => {
    const { pg, name } = await migratedClone((id) => id <= "033");
    expect((await statusOf(pg))["035"]).toBe("missing");
    const before = await tables(pg);
    const user = Number((await one(pg, "insert into users (full_name, email, role, password_hash) values ('Asha Rao', 'asha@example.com', 'TC', 'x') returning id")).id);
    await applyFile(runner(pg), name, read(UP));
    await applyFile(runner(pg), name, read(UP)); // twice: no error, no change
    expect((await statusOf(pg))["035"]).toBe("applied");
    expect((await tables(pg)).filter((t: string) => !before.includes(t))).toEqual(["portal_checklist", "user_roles"]);
    expect(Number((await one(pg, "select count(*)::int n from users")).n)).toBe(1); // data untouched
    expect((await one(pg, "select role from users where id = $1", [user])).role).toBe("TC"); // users.role stays the main role
    await pg.close();
  });

  it("its rules: known roles and statuses only, lines 0-9; an account's rows go with the account", async () => {
    const { pg } = await migratedClone();
    const id = Number((await one(pg, "insert into users (full_name, email, role, password_hash) values ('Asha Rao', 'asha@example.com', 'TC', 'x') returning id")).id);
    await pg.query("insert into user_roles (user_id, role) values ($1, 'PA')", [id]);
    expect((await one(pg, "select status from user_roles where user_id = $1", [id])).status).toBe("pending"); // the default
    await expect(pg.query("insert into user_roles (user_id, role) values ($1, 'admin')", [id])).rejects.toThrow(/user_roles_role_ck/);
    await expect(pg.query("insert into user_roles (user_id, role, status) values ($1, 'TC', 'approved')", [id])).rejects.toThrow(/user_roles_status_ck/);
    await expect(pg.query("insert into portal_checklist (user_id, role, item) values ($1, 'TC', 10)", [id])).rejects.toThrow(/portal_checklist_item_ck/);
    await pg.query("insert into portal_checklist (user_id, role, item) values ($1, 'TC', 0)", [id]);
    await pg.query("delete from users where id = $1", [id]);
    expect(Number((await one(pg, "select (select count(*) from user_roles) + (select count(*) from portal_checklist) n")).n)).toBe(0);
    await pg.close();
  });

  it("the rollback refuses while an administrator's decision would be lost, then drops only the two tables", async () => {
    const { pg, name } = await migratedClone();
    const admin = Number((await one(pg, "insert into users (full_name, email, role, password_hash) values ('Boss', 'boss@example.com', 'admin', 'x') returning id")).id);
    const t = Number((await one(pg, "insert into users (full_name, email, role, password_hash) values ('Asha Rao', 'asha@example.com', 'TC', 'x') returning id")).id);
    await pg.query("insert into user_roles (user_id, role, status, decided_by) values ($1, 'TC', 'verified', $2)", [t, admin]);
    const before = await tables(pg);
    await expect(applyFile(runner(pg), name, read(DOWN))).rejects.toThrow(/would be lost/);
    await pg.exec("ROLLBACK").catch(() => undefined);
    expect(await exists(pg, "user_roles")).toBe(true);
    await pg.query("select set_config('rv.allow_role_data_loss', 'yes', false)");
    await applyFile(runner(pg), name, read(DOWN));
    const after = await tables(pg);
    expect(before.filter((x: string) => !after.includes(x))).toEqual(["portal_checklist", "user_roles"]);
    expect((await statusOf(pg))["035"]).toBe("missing");
    await pg.close();
  });
});
