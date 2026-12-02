// Migration 034 (the Student Dashboard's records): only additions, safe to run twice, its rules hold (classes from the profile list,
// UDISE codes, steps numbered once per project, results/files/sample rules), --status knows it, and its rollback refuses while a real
// record exists but removes a database that holds only sample rows. In-process databases only.
import { readFileSync } from "node:fs";
import { describe, expect, it } from "vitest";
import { applyFile } from "../scripts/migrate.mjs";
import { evaluate, readSnapshot } from "../scripts/migration-status.mjs";
import { migratedClone } from "./helpers/migratedClone";

const read = (p: string) => readFileSync(p, "utf8");
const UP = "db/migrations/034_student_dashboard.sql", DOWN = "db/rollback/034_down.sql";
const TABLES = ["school_kits", "projects", "project_steps", "student_project_progress", "student_mentors", "clubs", "club_members", "club_activities", "competitions", "competition_entries", "certificates", "portfolio_items"];
const runner = (pg: any) => ({ setExpected: (n: string) => pg.query("select set_config('rv.expected_db', $1, false)", [n]), exec: (sql: string) => pg.exec(sql) });
const rows = async (pg: any, sql: string, params: unknown[] = []) => (await pg.query(sql, params)).rows as any[];
const one = async (pg: any, sql: string, params: unknown[] = []) => (await rows(pg, sql, params))[0];
const statusOf = async (pg: any) => Object.fromEntries(evaluate(await readSnapshot((sql: string) => pg.query(sql) as never)).map((m: any) => [m.id, m.status]));
const exists = async (pg: any, rel: string) => (await one(pg, "select to_regclass($1) is not null as ok", [rel])).ok === true;
const refused = async (pg: any, sql: string, params: unknown[] = []) => { try { await pg.query(sql, params); return false; } catch { return true; } };

describe("migration 034: the Student Dashboard's records", () => {
  it("is missing at 033 and applied after it runs; running it twice changes nothing; it touches no earlier table", async () => {
    const { pg, name } = await migratedClone((id) => id <= "033");
    expect((await statusOf(pg))["034"]).toBe("missing");
    const columnsBefore = await rows(pg, "select table_name, column_name, data_type from information_schema.columns where table_schema = current_schema() order by 1, 2");
    await applyFile(runner(pg), name, read(UP));
    expect((await statusOf(pg))["034"]).toBe("applied");
    for (const t of TABLES) expect(await exists(pg, t), t).toBe(true);
    await applyFile(runner(pg), name, read(UP)); // again
    expect((await statusOf(pg))["034"]).toBe("applied");
    const columnsAfter = await rows(pg, "select table_name, column_name, data_type from information_schema.columns where table_schema = current_schema() order by 1, 2");
    expect(columnsAfter.filter((c) => !TABLES.includes(c.table_name))).toEqual(columnsBefore); // every earlier table exactly as it was
    expect(Object.entries(await statusOf(pg)).filter(([id]) => id <= "034").every(([, s]) => s === "applied")).toBe(true); // 035 and 036 come after it
    await pg.close();
  });

  it("only adds: no DROP, DELETE, TRUNCATE or UPDATE, and it refuses without the confirmed database name", async () => {
    expect(read(UP).replace(/--.*$/gm, "")).not.toMatch(/\b(DROP|TRUNCATE|DELETE FROM|UPDATE\s+\w+\s+SET|ALTER TABLE)\b/i);
    const { pg } = await migratedClone((id) => id <= "033");
    await expect(pg.exec(read(UP))).rejects.toThrow(/rv\.expected_db is not set/);
    await pg.exec("ROLLBACK"); // the file's own BEGIN is still open after its refusal
    expect(await exists(pg, "projects")).toBe(false);
    await pg.close();
  });

  it("its rules: classes from the profile's list, 11-digit UDISE codes, one step per number, result values, a sample certificate never has a file, a real one always does", async () => {
    const { pg } = await migratedClone();
    const u = Number((await one(pg, "insert into users (full_name, email, role, password_hash) values ('Asha', 'asha@example.test', 'ST', 'x') returning id")).id);
    expect(await refused(pg, "insert into projects (title, class_levels) values ('X', array['Class 9-10'])")).toBe(true); // a hyphen, not the profile's dash
    const p = Number((await one(pg, "insert into projects (title, class_levels, kits) values ('Line follower', array['Class 9–10','ITI'], array['Arduino Uno']) returning id")).id);
    expect(await refused(pg, "insert into school_kits (school_udise, kit_name) values ('2800000010', 'Arduino Uno')")).toBe(true);
    expect(await refused(pg, "insert into school_kits (school_udise, kit_name) values ('2800000010A', 'Arduino Uno')")).toBe(true);
    await pg.query("insert into school_kits (school_udise, kit_name) values ('28000000101', 'Arduino Uno')");
    expect(await refused(pg, "insert into school_kits (school_udise, kit_name) values ('28000000101', ' arduino uno ')")).toBe(true); // the same kit twice
    await pg.query("insert into project_steps (project_id, position, title) values ($1, 1, 'Build')", [p]);
    expect(await refused(pg, "insert into project_steps (project_id, position, title) values ($1, 1, 'Again')", [p])).toBe(true);
    const k = Number((await one(pg, "insert into competitions (name, starts_on) values ('League', '2026-11-01') returning id")).id);
    expect(await refused(pg, "insert into competition_entries (competition_id, user_id, result) values ($1, $2, 'gold')", [k, u])).toBe(true);
    expect(await refused(pg, "insert into competitions (name, starts_on, ends_on) values ('Back', '2026-11-02', '2026-11-01')")).toBe(true);
    const c = Number((await one(pg, "insert into clubs (name) values ('ATL Club') returning id")).id);
    expect(await refused(pg, "insert into club_members (club_id, user_id, joined_on, left_on) values ($1, $2, '2026-11-02', '2026-11-01')", [c, u])).toBe(true);
    expect(await refused(pg, "insert into certificates (user_id, title, is_demo, file_name, mime, byte_size, file_sha256, data) values ($1, 'Fake', true, 'f.pdf', 'application/pdf', 1, $2, '\\x41')", [u, "a".repeat(64)])).toBe(true);
    expect(await refused(pg, "insert into certificates (user_id, title) values ($1, 'Real without a file')", [u])).toBe(true);
    await pg.query("insert into certificates (user_id, title, is_demo) values ($1, 'Sample', true)", [u]);
    expect(await refused(pg, "insert into certificates (user_id, title, file_name, mime, byte_size, file_sha256, data) values ($1, 'Exe', 'x.exe', 'application/x-msdownload', 1, $2, '\\x41')", [u, "a".repeat(64)])).toBe(true);
    expect(await refused(pg, "insert into portfolio_items (user_id, kind, title) values ($1, 'work_sample', 'Nothing to show')", [u])).toBe(true); // a real item needs a file or a link
    expect(await refused(pg, "insert into portfolio_items (user_id, kind, title, link_url) values ($1, 'work_sample', 'Plain http', 'http://x.example')", [u])).toBe(true);
    await pg.query("insert into portfolio_items (user_id, kind, title, link_url) values ($1, 'work_sample', 'Video', 'https://video.example/1')", [u]);
    expect(await refused(pg, "insert into student_mentors (student_id, mentor_id) values ($1, $1)", [u])).toBe(true);
    // deleting the student removes their records with them
    await pg.query("insert into student_project_progress (user_id, step_id) select $1, id from project_steps", [u]);
    await pg.query("delete from users where id = $1", [u]);
    for (const t of ["student_project_progress", "certificates", "portfolio_items"]) expect(Number((await one(pg, `select count(*)::int n from ${t}`)).n), t).toBe(0);
    await pg.close();
  });

  it("the rollback refuses while a real record exists; with only sample rows it removes the tables, and 034 can be applied again", async () => {
    const { pg, name } = await migratedClone();
    await pg.query("insert into projects (title, is_demo) values ('Sample bot', true)");
    await pg.query("insert into clubs (name) values ('A real club')");
    await expect(applyFile(runner(pg), name, read(DOWN))).rejects.toThrow(/1 real record\(s\)/);
    expect(await exists(pg, "clubs")).toBe(true);
    await pg.query("delete from clubs");
    await applyFile(runner(pg), name, read(DOWN));
    for (const t of TABLES) expect(await exists(pg, t), t).toBe(false);
    expect((await statusOf(pg))["034"]).toBe("missing");
    await applyFile(runner(pg), name, read(UP));
    expect((await statusOf(pg))["034"]).toBe("applied");
    await pg.close();
  });
});
