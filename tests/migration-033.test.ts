// Migration 033 (the admin Plugins module removed): fields a WordPress plugin added become NORMAL fields (source admin; name, slug,
// description, icon, status and the contributions that chose them unchanged; one Audit Log line each says which plugin added it), then
// the plugin registry goes: the tables plugins and plugin_fields, sector_robot_types.plugin_key with its foreign key and index, and the
// rule that a plugin's field could never be deleted. Safe to run twice; 030 and 031 still read "applied" after it (what 033 removed is
// "removed by 033 on purpose"); its rollback brings the empty structure back. In-process databases only.
import { readFileSync } from "node:fs";
import { describe, expect, it } from "vitest";
import { applyFile } from "../scripts/migrate.mjs";
import { evaluate, readSnapshot } from "../scripts/migration-status.mjs";
import { migratedClone } from "./helpers/migratedClone";

const read = (p: string) => readFileSync(p, "utf8");
const UP = "db/migrations/033_plugins_module_removed.sql", DOWN = "db/rollback/033_down.sql";
const runner = (pg: any) => ({ setExpected: (n: string) => pg.query("select set_config('rv.expected_db', $1, false)", [n]), exec: (sql: string) => pg.exec(sql) });
const rows = async (pg: any, sql: string, params: unknown[] = []) => (await pg.query(sql, params)).rows as any[];
const one = async (pg: any, sql: string, params: unknown[] = []) => (await rows(pg, sql, params))[0];
const statusOf = async (pg: any) => Object.fromEntries(evaluate(await readSnapshot((sql: string) => pg.query(sql) as never)).map((m: any) => [m.id, m.status]));
const exists = async (pg: any, rel: string) => (await one(pg, "select to_regclass($1) is not null as ok", [rel])).ok === true;
const column = async (pg: any) => (await one(pg, "select count(*)::int n from information_schema.columns where table_name = 'sector_robot_types' and column_name = 'plugin_key'")).n === 1;

/** A database at 032 with a plugin and its three fields in the three states it could leave them in (active, hidden while the plugin was
 *  off, archived after it was uninstalled), an Admin's own field, and a contribution of each kind that chose the plugin's field. */
async function pluginWorld(pg: any) {
  const admin = Number((await one(pg, "insert into users (full_name, email, role, password_hash) values ('Asha Admin', 'admin@example.com', 'admin', 'x') returning id")).id);
  const member = Number((await one(pg, "insert into users (full_name, email, role, password_hash) values ('Neha Sharma', 'neha@example.com', 'ST', 'x') returning id")).id);
  const sector = Number((await one(pg, "insert into sectors (slug, name, sort_order) values ('education', 'Education', 20) returning id")).id);
  await pg.query("insert into plugins (plugin_key, name, version) values ('classroom-kit', 'Classroom Kit', '1.2.0')");
  const ids: Record<string, number> = {};
  for (const [slug, name, status, state] of [["kit-finder", "Kit finder", "active", "created"], ["kit-loans", "Kit loans", "hidden", "hidden"], ["old-kits", "Old kits", "archived", "archived"]]) {
    ids[slug] = Number((await one(pg, "insert into sector_robot_types (sector_id, slug, name, sort_order, source, plugin_key, status, description, icon, updated_by) values ($1, $2, $3, 10, 'plugin', 'classroom-kit', $4, 'Added by Classroom Kit.', 'K', $5) returning id",
      [sector, slug, name, status, admin])).id);
    await pg.query("insert into plugin_fields (plugin_key, sector_id, field_slug, field_name, field_id, state) values ('classroom-kit', $1, $2, $3, $4, $5)", [sector, slug, name, ids[slug], state]);
  }
  ids.own = Number((await one(pg, "insert into sector_robot_types (sector_id, slug, name, sort_order) values ($1, 'tutor-robots', 'Tutor robots', 5) returning id", [sector])).id);
  const form = Number((await one(pg, "insert into contributions (user_id, type, title, body, status) values ($1, 'improve', 'Kits for the school lab', 'Sent with the current form, long enough.', 'draft') returning id", [member])).id);
  await pg.query("insert into contribution_scopes (contribution_id, sector_id, robot_type_id) values ($1, $2, $3)", [form, sector, ids["kit-finder"]]);
  const v = JSON.stringify({ title: "Borrow kits", description: "A description that is long enough to send.", sector: "education", robotType: "kit-finder", categories: ["Projects"], suitableFor: [], learningPath: "" });
  const idea = Number((await one(pg, "insert into cw_contributions (user_id, contributor_name, contributor_type, kind, original, proposed) values ($1, 'Neha Sharma', 'ST', 'New idea', $2::jsonb, $2::jsonb) returning id", [member, v])).id);
  return { sector, ids, form, idea };
}

describe("migration 033: the admin Plugins module removed", () => {
  it("is missing at 032, applied after it runs; 030 and 031 still read applied; it needs 030 and 031 first", async () => {
    const { pg, name } = await migratedClone((id) => id <= "032");
    const before = await statusOf(pg);
    expect(before["033"]).toBe("missing");
    expect([before["030"], before["031"], before["032"]]).toEqual(["applied", "applied", "applied"]);
    await applyFile(runner(pg), name, read(UP));
    const after = await statusOf(pg);
    expect([after["030"], after["031"], after["032"], after["033"]]).toEqual(["applied", "applied", "applied", "applied"]);
    await pg.close();
    const old = await migratedClone((id) => id <= "029");
    await expect(applyFile(runner(old.pg), old.name, read(UP))).rejects.toThrow(/apply migrations 030 and 031 first/);
    expect(await statusOf(old.pg)).toMatchObject({ "033": "missing" }); // a database that never had the plugin registry is not "033 applied"
    await old.pg.close();
  });

  it("converts every plugin field to a normal field first (status, content and contributions kept; one Audit Log line each), then drops the registry", async () => {
    const { pg, name } = await migratedClone((id) => id <= "032");
    const w = await pluginWorld(pg);
    const fields = async () => rows(pg, "select slug, name, source, status, is_active, description, icon, sort_order from sector_robot_types where sector_id = $1 order by id", [w.sector]);
    const was = (await fields()).map(({ source: _s, ...rest }) => rest);
    await applyFile(runner(pg), name, read(UP));
    const now = await fields();
    expect(now.map((f) => f.source)).toEqual(["admin", "admin", "admin", "admin"]); // the plugin's three and the Admin's own
    expect(now.map(({ source: _s, ...rest }) => rest)).toEqual(was); // name, slug, status (active / hidden / archived), description, icon, order
    expect(now.map((f) => [f.slug, f.status, f.is_active])).toEqual([["kit-finder", "active", true], ["kit-loans", "hidden", false], ["old-kits", "archived", false], ["tutor-robots", "active", true]]);
    // the contributions that chose the plugin's field still point at it
    expect((await one(pg, "select robot_type_id from contribution_scopes where contribution_id = $1", [w.form])).robot_type_id).toBe(w.ids["kit-finder"]);
    expect((await one(pg, "select field_id from cw_contributions where id = $1", [w.idea])).field_id).toBe(w.ids["kit-finder"]);
    // the Audit Log keeps which plugin added each one
    const log = await rows(pg, "select actor_role, action, target_type, target_id, meta from audit_log where meta->>'backfill' = '033' order by target_id");
    expect(log.map((r) => [r.actor_role, r.action, r.target_type, Number(r.target_id), r.meta.plugin, r.meta.pluginName, r.meta.pluginState, r.meta.status])).toEqual([
      ["system", "migrated", "field", w.ids["kit-finder"], "classroom-kit", "Classroom Kit", "created", "active"],
      ["system", "migrated", "field", w.ids["kit-loans"], "classroom-kit", "Classroom Kit", "hidden", "hidden"],
      ["system", "migrated", "field", w.ids["old-kits"], "classroom-kit", "Classroom Kit", "archived", "archived"],
    ]);
    expect(log[0].meta.note).toBe('"Kit finder" was added by the plugin Classroom Kit; it is now a normal field (the Plugins module was removed).');
    // the registry is gone
    expect([await exists(pg, "plugins"), await exists(pg, "plugin_fields"), await exists(pg, "sector_robot_types_plugin_idx"), await column(pg)]).toEqual([false, false, false, false]);
    expect((await one(pg, "select count(*)::int n from pg_trigger where tgname = 'sector_robot_types_keep_plugin'")).n).toBe(0);
    expect((await one(pg, "select count(*)::int n from pg_proc where proname = 'rv_field_keep_plugin'")).n).toBe(0);
    expect((await one(pg, "select pg_get_constraintdef(oid) d from pg_constraint where conname = 'sector_robot_types_source_ck'")).d).not.toContain("plugin");
    // a former plugin field is an ordinary field now: an unused one can be deleted; 'plugin' is no longer a source
    await pg.query("delete from sector_robot_types where id = $1", [w.ids["old-kits"]]);
    await expect(pg.query("update sector_robot_types set source = 'plugin' where id = $1", [w.ids["kit-loans"]])).rejects.toThrow(/source_ck/);
    await pg.close();
  });

  it("is safe to run twice (the second run changes nothing and adds no Audit Log line)", async () => {
    const { pg, name } = await migratedClone((id) => id <= "032");
    await pluginWorld(pg);
    await applyFile(runner(pg), name, read(UP));
    const snap = async () => JSON.stringify([await rows(pg, "select id, source, status from sector_robot_types order by id"), await rows(pg, "select count(*)::int n from audit_log")]);
    const once = await snap();
    await applyFile(runner(pg), name, read(UP));
    expect(await snap()).toBe(once);
    await pg.close();
  });

  it("its rollback brings the empty structure back exactly as 030 and 031 made it (030 and 031 read applied by their own objects again)", async () => {
    const { pg, name } = await migratedClone((id) => id <= "032");
    await applyFile(runner(pg), name, read(UP));
    await applyFile(runner(pg), name, read(DOWN));
    expect([await exists(pg, "plugins"), await exists(pg, "plugin_fields"), await column(pg)]).toEqual([true, true, true]);
    const st = await statusOf(pg);
    expect([st["030"], st["031"], st["033"]]).toEqual(["applied", "applied", "missing"]);
    await pg.query("insert into plugins (plugin_key, name) values ('classroom-kit', 'Classroom Kit')");
    await pg.query("insert into plugin_fields (plugin_key, sector_id, field_slug, field_name, state) select 'classroom-kit', id, 'x-field', 'X field', 'archived' from sectors order by id limit 1");
    await applyFile(runner(pg), name, read(UP)); // and forward again
    expect((await statusOf(pg))["033"]).toBe("applied");
    await pg.close();
  });

  it("refuses the wrong database and runs only through the runner's guard", async () => {
    const { pg } = await migratedClone((id) => id <= "032");
    await expect(applyFile(runner(pg), "another_db", read(UP))).rejects.toThrow(/Wrong database/);
    await pg.query("select set_config('rv.expected_db', '', false)"); // as if run by hand, outside the runner
    await expect(pg.exec(read(UP))).rejects.toThrow(/rv.expected_db is not set/);
    await pg.exec("ROLLBACK").catch(() => undefined);
    expect(await exists(pg, "plugins")).toBe(true); // nothing was changed
    await pg.close();
  });
});
