// Migration 031 (the plugins' state; a plugin's fields follow it): two new columns with defaults (plugins.wp_state: what the website
// reports; plugins.admin_state: the Admin's choice), a check that keeps enabled / uninstalled_at in line with them, and 030's
// plugin_fields.state check widened under the SAME name ('hidden', 'archived'). Rows written before it get a matching wp_state, once.
// Safe to run twice; its rollback refuses while a row uses a new value or an Admin switched a plugin off. In-process databases only.
import { readFileSync } from "node:fs";
import { describe, expect, it } from "vitest";
import { applyFile } from "../scripts/migrate.mjs";
import { evaluate, readSnapshot } from "../scripts/migration-status.mjs";
import { migratedClone } from "./helpers/migratedClone";

const read = (p: string) => readFileSync(p, "utf8");
const UP = "db/migrations/031_plugin_states.sql", DOWN = "db/rollback/031_down.sql";
const runner = (pg: any) => ({ setExpected: (n: string) => pg.query("select set_config('rv.expected_db', $1, false)", [n]), exec: (sql: string) => pg.exec(sql) });
const rejects = async (p: Promise<unknown>, re: RegExp) => { await expect(p).rejects.toThrow(re); };
const status = async (pg: any, id: string) => evaluate(await readSnapshot((sql: string) => pg.query(sql) as never)).find((m) => m.id === id)!;
const def = async (pg: any) => ((await pg.query("select pg_get_constraintdef(oid) d from pg_constraint where conname = 'plugin_fields_state_ck'")).rows[0] as any)?.d;
const states = async (pg: any) => ((await pg.query("select plugin_key || ':' || wp_state || '/' || admin_state s from plugins order by plugin_key")).rows as any[]).map((r) => r.s);
const columns = async (pg: any) => ((await pg.query("select column_name c from information_schema.columns where table_name = 'plugins' and column_name in ('wp_state', 'admin_state') order by 1")).rows as any[]).map((r) => r.c);
async function pluginField(pg: any) {
  await pg.query("insert into sectors (slug, name) values ('education', 'Education') on conflict do nothing");
  await pg.query("insert into plugins (plugin_key, name) values ('classroom-kit', 'Classroom Kit')");
  const f = ((await pg.query("insert into sector_robot_types (sector_id, slug, name, source, plugin_key) select id, 'kit-finder', 'Kit finder', 'plugin', 'classroom-kit' from sectors where slug = 'education' returning id")).rows[0] as any).id;
  return ((await pg.query("insert into plugin_fields (plugin_key, sector_id, field_slug, field_name, field_id) select 'classroom-kit', id, 'kit-finder', 'Kit finder', $1 from sectors where slug = 'education' returning id", [f])).rows[0] as any).id;
}

describe("migration 031", () => {
  it("is missing on 001-030, applied after it runs, and needs 030 first", async () => {
    const before = await migratedClone((id) => id <= "030");
    expect((await status(before.pg, "031")).status).toBe("missing");
    await applyFile(runner(before.pg), before.name, read(UP));
    expect((await status(before.pg, "031")).status).toBe("applied");
    expect((await status(before.pg, "030")).status).toBe("applied");
    await before.pg.close();
    const old = await migratedClone((id) => id <= "029");
    expect(await status(old.pg, "031")).toMatchObject({ status: "missing", blockedBy: ["030"] });
    await rejects(applyFile(runner(old.pg), old.name, read(UP)), /Migration 030 is missing/);
    await old.pg.close();
  });
  it("keeps every row and allows the two new field states (and nothing else); safe to run twice", async () => {
    const { pg, name } = await migratedClone((id) => id <= "030");
    const id = await pluginField(pg);
    await rejects(pg.query("update plugin_fields set state = 'hidden' where id = $1", [id]), /state_ck/); // 030 alone
    await applyFile(runner(pg), name, read(UP));
    const once = await def(pg);
    await applyFile(runner(pg), name, read(UP));
    expect(await def(pg)).toBe(once);
    for (const s of ["hidden", "archived", "skipped", "created"]) await pg.query("update plugin_fields set state = $2 where id = $1", [id, s]);
    await rejects(pg.query("update plugin_fields set state = 'deleted' where id = $1", [id]), /state_ck/);
    expect(((await pg.query("select count(*)::int n from plugin_fields")).rows[0] as any).n).toBe(1);
    await pg.close();
  });
  it("the plugins' two states: defaults, a matching wp_state for rows written before it (once), and enabled / uninstalled_at kept in line", async () => {
    const { pg, name } = await migratedClone((id) => id <= "030");
    await pg.query("insert into plugins (plugin_key, name) values ('on-one', 'On'), ('off-one', 'Off'), ('gone-one', 'Gone')");
    await pg.query("update plugins set enabled = false where plugin_key in ('off-one', 'gone-one')");
    await pg.query("update plugins set uninstalled_at = now() where plugin_key = 'gone-one'");
    await applyFile(runner(pg), name, read(UP));
    expect(await states(pg)).toEqual(["gone-one:deleted/on", "off-one:inactive/on", "on-one:active/on"]);
    await pg.query("insert into plugins (plugin_key, name) values ('new-one', 'New')");
    expect(await states(pg)).toContain("new-one:active/on");
    // an Admin switches one off: enabled must follow (the check refuses a row that disagrees)
    await rejects(pg.query("update plugins set admin_state = 'disabled' where plugin_key = 'on-one'"), /plugins_effective_ck/);
    await pg.query("update plugins set admin_state = 'disabled', enabled = false where plugin_key = 'on-one'");
    await rejects(pg.query("update plugins set admin_state = 'uninstalled', enabled = false where plugin_key = 'new-one'"), /plugins_effective_ck/); // needs uninstalled_at
    await pg.query("update plugins set admin_state = 'uninstalled', enabled = false, uninstalled_at = now() where plugin_key = 'new-one'");
    await rejects(pg.query("update plugins set wp_state = 'gone' where plugin_key = 'off-one'"), /plugins_wp_state_ck/);
    await rejects(pg.query("update plugins set admin_state = 'paused', enabled = false where plugin_key = 'off-one'"), /plugins_admin_state_ck/);
    // run again: the fill does not run twice (on-one keeps wp_state active although it is not enabled now)
    await applyFile(runner(pg), name, read(UP));
    expect(await states(pg)).toEqual(["gone-one:deleted/on", "new-one:active/uninstalled", "off-one:inactive/on", "on-one:active/disabled"]);
    await pg.close();
  });
  it("the rollback refuses while a field is hidden or archived by its plugin, or an Admin switched a plugin off; otherwise it restores 030", async () => {
    const plain = await migratedClone((id) => id <= "030");
    const check030 = await def(plain.pg);
    await plain.pg.close();
    const { pg, name } = await migratedClone((id) => id <= "031");
    const id = await pluginField(pg);
    await pg.query("update plugin_fields set state = 'archived' where id = $1", [id]);
    await rejects(applyFile(runner(pg), name, read(DOWN)), /1 plugin field\(s\) are hidden or archived/);
    await pg.exec("ROLLBACK").catch(() => undefined);
    await pg.query("update plugin_fields set state = 'created' where id = $1", [id]);
    await pg.query("update plugins set admin_state = 'disabled', enabled = false where plugin_key = 'classroom-kit'");
    await rejects(applyFile(runner(pg), name, read(DOWN)), /1 plugin\(s\) were switched off by an Admin/);
    await pg.exec("ROLLBACK").catch(() => undefined);
    await pg.query("update plugins set admin_state = 'on', enabled = true where plugin_key = 'classroom-kit'");
    await applyFile(runner(pg), name, read(DOWN));
    expect(await def(pg)).toBe(check030);
    expect(await columns(pg)).toEqual([]);
    expect((await status(pg, "031")).status).toBe("missing");
    expect(((await pg.query("select count(*)::int n from plugin_fields")).rows[0] as any).n).toBe(1);
    await pg.close();
  });
});
