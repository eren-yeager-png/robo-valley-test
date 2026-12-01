// Migration 036 (the website's other sector pages become sectors of the Contribute form: Healthcare, Automotive & Mobility,
// Manufacturing & Industrial) and its rollback, on in-process PostgreSQL (PGlite). Throwaway in-memory databases only.
import { PGlite } from "@electric-sql/pglite";
import { readFileSync } from "node:fs";
import { resolve } from "node:path";
import { describe, expect, it } from "vitest";
import { applyFile } from "../scripts/migrate.mjs";
import { MIGRATIONS, migrationStatus, statusOf } from "../scripts/migration-status.mjs";
import { SECTOR_COUNTS_SQL } from "../src/lib/contributionHub";
import { migratedClone } from "./helpers/migratedClone";

const read = (p: string) => readFileSync(resolve(p), "utf8");
const runner = (pg: PGlite) => ({
  setExpected: (n: string) => pg.query("select set_config('rv.expected_db', $1, false)", [n]),
  exec: (sql: string) => pg.exec(sql),
});
const UP = "db/migrations/036_website_sectors.sql";
const DOWN = "db/rollback/036_down.sql";
const rows = async (pg: PGlite, sql: string) => (await pg.query(sql)).rows as any[];
const SECTORS = "select slug, name, sort_order, is_active, is_demo from sectors order by sort_order, slug";
const AGRI = { slug: "agriculture-dairy", name: "Agriculture & Dairy", sort_order: 10, is_active: true, is_demo: false };
const ADDED = [
  { slug: "automotive-mobility", name: "Automotive & Mobility", sort_order: 20, is_active: true, is_demo: false },
  { slug: "healthcare", name: "Healthcare", sort_order: 30, is_active: true, is_demo: false },
  { slug: "manufacturing-industrial", name: "Manufacturing & Industrial", sort_order: 40, is_active: true, is_demo: false },
];

/** A database with every migration but 036 (016's Agriculture & Dairy is there). */
const before036 = () => migratedClone((id) => id !== "036");

describe("migration 036", () => {
  it("adds exactly the three sectors, open and not sample rows; Agriculture & Dairy is untouched; the form's list then has all four", async () => {
    const { pg, name } = await before036();
    expect(await rows(pg, SECTORS)).toEqual([AGRI]);
    const agriBefore = await rows(pg, "select id, xmin::text from sectors where slug = 'agriculture-dairy'");
    await applyFile(runner(pg), name, read(UP));
    expect(await rows(pg, SECTORS)).toEqual([AGRI, ...ADDED]);
    expect(await rows(pg, "select id, xmin::text from sectors where slug = 'agriculture-dairy'")).toEqual(agriBefore); // the row was not even rewritten
    expect((await rows(pg, SECTOR_COUNTS_SQL)).map((r) => r.slug)).toEqual(["agriculture-dairy", "automotive-mobility", "healthcare", "manufacturing-industrial"]);
    expect(await rows(pg, "select count(*)::int n from sector_robot_types")).toEqual([{ n: 0 }]); // no robot types, no questions added
    expect(await rows(pg, "select count(*)::int n from sector_questions")).toEqual([{ n: 0 }]);
    await pg.close();
  });

  it("running it twice changes nothing, and a sector an administrator renamed or switched off stays as they left it", async () => {
    const { pg, name } = await before036();
    await applyFile(runner(pg), name, read(UP));
    await pg.exec("update sectors set is_active = false where slug = 'healthcare'; update sectors set name = 'Automotive and Mobility' where slug = 'automotive-mobility'");
    const after = await rows(pg, "select id, slug, name, sort_order, is_active, is_demo, xmin::text from sectors order by id");
    await applyFile(runner(pg), name, read(UP));
    expect(await rows(pg, "select id, slug, name, sort_order, is_active, is_demo, xmin::text from sectors order by id")).toEqual(after);
    await pg.close();
  });

  it("a sector that already exists under the same slug is left exactly as it was (no existing row is changed)", async () => {
    const { pg, name } = await before036();
    await pg.exec("insert into sectors (slug, name, sort_order, is_active) values ('healthcare', 'Health', 7, false)");
    await applyFile(runner(pg), name, read(UP));
    expect(await rows(pg, "select slug, name, sort_order, is_active from sectors where slug = 'healthcare'")).toEqual([{ slug: "healthcare", name: "Health", sort_order: 7, is_active: false }]);
    expect((await rows(pg, SECTORS)).map((r) => r.slug)).toEqual(["healthcare", "agriculture-dairy", "automotive-mobility", "manufacturing-industrial"]);
    await pg.close();
  });

  it("the status reads 'missing' before and 'applied' after (its checks are the three sectors), and needs nothing but 012 and 016", async () => {
    const { pg, name } = await before036();
    const status = async () => statusOf(await migrationStatus((sql: string) => pg.query(sql)), "036")!;
    expect((await status()).status).toBe("missing");
    expect((await status()).absent).toEqual(["sector automotive-mobility", "sector healthcare", "sector manufacturing-industrial"]);
    await applyFile(runner(pg), name, read(UP));
    expect((await status()).status).toBe("applied");
    expect(MIGRATIONS.find((m) => m.id === "036")!.requires).toEqual(["012", "016"]);
    expect(MIGRATIONS.find((m) => m.id === "036")!.requires).not.toContain("035"); // 035 (the role portals work) exists now, and 036 does not need it
    await pg.close();
  });

  it("refuses a database other than the one confirmed, changing nothing", async () => {
    const { pg } = await before036();
    await expect(applyFile(runner(pg), "some_other_db", read(UP))).rejects.toThrow(/Wrong database/);
    expect(await rows(pg, SECTORS)).toEqual([AGRI]);
    await pg.close();
  });
});

describe("rollback 036", () => {
  it("removes the three sectors while nothing uses them; Agriculture & Dairy stays; the status reads 'missing' again", async () => {
    const { pg, name } = await before036();
    await applyFile(runner(pg), name, read(UP));
    await applyFile(runner(pg), name, read(DOWN));
    expect(await rows(pg, SECTORS)).toEqual([AGRI]);
    expect(statusOf(await migrationStatus((sql: string) => pg.query(sql)), "036")!.status).toBe("missing");
    await pg.close();
  });

  it("refuses and changes nothing while a contribution is filed under one of them", async () => {
    const { pg, name } = await before036();
    await applyFile(runner(pg), name, read(UP));
    await pg.exec("insert into users (full_name,email,role,password_hash) values ('A','a@example.com','TC','x')");
    await pg.exec("insert into contributions (user_id,type,title,body) values (1,'problem','A title','A body that is long enough.')");
    await pg.exec("insert into contribution_scopes (contribution_id, sector_id) select 1, id from sectors where slug = 'healthcare'");
    await expect(applyFile(runner(pg), name, read(DOWN))).rejects.toThrow(/has contributions, so it was not removed/);
    expect(await rows(pg, SECTORS)).toEqual([AGRI, ...ADDED]);
    await pg.close();
  });

  it("refuses while an idea of the contribution workflow names one of them", async () => {
    const { pg, name } = await before036();
    await applyFile(runner(pg), name, read(UP));
    await pg.exec("insert into users (full_name,email,role,password_hash) values ('A','a@example.com','TC','x')");
    await pg.exec(`insert into cw_contributions (user_id, contributor_name, contributor_type, kind, original, proposed) values (1, 'A', 'TC', 'New idea', '{"title":"x","sector":"manufacturing-industrial"}'::jsonb, '{"title":"x","sector":"manufacturing-industrial"}'::jsonb)`);
    await expect(applyFile(runner(pg), name, read(DOWN))).rejects.toThrow(/ideas in the contribution workflow/);
    expect(await rows(pg, SECTORS)).toEqual([AGRI, ...ADDED]);
    await pg.close();
  });

  it("refuses while a field a WordPress plugin added (030 to 032) names one of them, on a database from before 033 dropped that table", async () => {
    const { pg, name } = await migratedClone((id) => id <= "032");
    await applyFile(runner(pg), name, read(UP));
    await pg.exec("insert into plugins (plugin_key, name) values ('ward-tools', 'Ward tools')");
    await pg.exec("insert into plugin_fields (plugin_key, sector_id, field_slug, field_name) select 'ward-tools', id, 'wards', 'Wards' from sectors where slug = 'healthcare'");
    await expect(applyFile(runner(pg), name, read(DOWN))).rejects.toThrow(/plugin fields \(030 to 032\)/);
    expect(await rows(pg, SECTORS)).toEqual([AGRI, ...ADDED]);
    await pg.exec("delete from plugin_fields"); // nothing uses them any more: the rollback goes through on that older database too
    await applyFile(runner(pg), name, read(DOWN));
    expect(await rows(pg, SECTORS)).toEqual([AGRI]);
    await pg.close();
  });
  it("keeps a row an administrator changed since 036 added it (with a notice), and removes the others", async () => {
    const { pg, name } = await before036();
    await applyFile(runner(pg), name, read(UP));
    await pg.exec("update sectors set sort_order = 5 where slug = 'healthcare'");
    await applyFile(runner(pg), name, read(DOWN));
    expect((await rows(pg, SECTORS)).map((r) => r.slug)).toEqual(["healthcare", "agriculture-dairy"]);
    await pg.close();
  });
});
