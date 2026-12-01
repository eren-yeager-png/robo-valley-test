// The role portals' demo seed (scripts/seed-role-portals-demo.mjs): what it adds, that running it twice changes nothing, and that the
// removal takes ONLY its own accounts (also once an administrator's Role verification about them is in the append-only Audit Log),
// leaving real accounts and the rule alone. The refusals before connecting are the contribution seed's own guards (tested there).
// In-process database with every migration; no real database.
import { describe, expect, it } from "vitest";
import { migratedClone } from "./helpers/migratedClone";
import { plan, PORTAL_DEMO_EMAILS, PORTAL_DEMO_USERS, removePortalDemo, seedPortalDemo } from "../scripts/seed-role-portals-demo.mjs";

const count = async (pg: any, sql: string) => Number((await pg.query(sql)).rows[0].n);
const firstRow = async (pg: any, sql: string, params: unknown[] = []) => (await pg.query(sql, params)).rows[0] as any;

describe("the role portals' demo seed", () => {
  it("plans 16 demo-domain accounts: the 12 roles, a Contributor, a pending Trainer, a Moderator and an Admin", () => {
    expect(PORTAL_DEMO_USERS).toHaveLength(16);
    expect(PORTAL_DEMO_EMAILS.every((e: string) => e.endsWith("@demo.robovalley.test"))).toBe(true);
    expect(new Set(PORTAL_DEMO_USERS.map((u: { role: string }) => u.role))).toEqual(new Set(["ST", "PA", "TC", "SA", "MG", "ME", "TR", "AR", "KS", "FS", "SP", "IP", "moderator", "admin"]));
    expect(plan().filter((l: string) => l.includes("pending verification"))).toHaveLength(2); // the College partner and the waiting Trainer
  });

  it("adds them twice without change, then removes only its own records, also after a verification is in the Audit Log", async () => {
    const { pg } = await migratedClone();
    await pg.query("insert into users (full_name, email, role, password_hash, role_verified_at) values ('Real Teacher', 'real@example.com', 'TC', 'x', now())");
    const real = Number((await firstRow(pg, "select id from users where email = 'real@example.com'")).id);
    const db = { query: (sql: string, params?: unknown[]) => pg.query(sql, params as never) };
    await seedPortalDemo(db);
    await seedPortalDemo(db);
    expect(await count(pg, "select count(*)::int n from users where email like 'portal.%@demo.robovalley.test'")).toBe(16);
    expect(await count(pg, "select count(*)::int n from users where email like 'portal.%@demo.robovalley.test' and role_verified_at is not null")).toBe(7); // Teacher, School admin, Management, Mentor, Trainer, CSR, Contributor
    const college = Number((await firstRow(pg, "select id from users where email = 'portal.college@demo.robovalley.test'")).id);
    expect((await firstRow(pg, "select role_verified_at from users where id = $1", [college])).role_verified_at).toBeNull();
    await pg.query("insert into audit_log (actor_id, actor_name, actor_role, action, target_type, target_id, meta) values (null, 'Admin', 'admin', 'role_verified', 'user', $1, '{}')", [college]);
    await pg.query("insert into audit_log (actor_id, actor_name, actor_role, action, target_type, target_id, meta) values (null, 'Admin', 'admin', 'role_verified', 'user', $1, '{}')", [real]); // a real decision
    await pg.query("BEGIN");
    expect(await removePortalDemo(db)).toBe(16);
    await pg.query("COMMIT");
    expect(await count(pg, "select count(*)::int n from users where email like '%@demo.robovalley.test'")).toBe(0);
    expect(await count(pg, "select count(*)::int n from audit_log where target_type = 'user'")).toBe(1); // only the real decision stays
    await expect(pg.query("delete from audit_log")).rejects.toThrow(/never changed or deleted/); // the append-only rule is back on
    expect(await count(pg, "select count(*)::int n from users where email = 'real@example.com' and role_verified_at is not null")).toBe(1);
    await pg.close();
  });
});
