// scripts/seed-student-demo.mjs and remove-student-demo.mjs: the same refusals as the contribution demo seed (never production, the
// named local or preview database only), a repeatable run, sample rows that follow the 034 rules (no certificate file), and a
// removal that takes ONLY the sample records. In-process databases only.
import { afterEach, describe, expect, it, vi } from "vitest";
import { migratedClone } from "./helpers/migratedClone";
import { DEMO_UDISE, STUDENT_DEMO_EMAILS, removeStudentDemo, seedStudentDemo, studentDemoPlan } from "../scripts/seed-student-demo.mjs";
import { assertDemoTarget } from "../scripts/seed-contribution-demo.mjs";

const count = async (pg: any, sql: string, params: unknown[] = []) => Number((await pg.query(sql, params)).rows[0].n);
afterEach(() => vi.unstubAllEnvs());

describe("refusals (shared with the contribution demo seed)", () => {
  const url = "postgresql://u:p@localhost:5432/rvdev";
  it("needs DEMO_MODE=1, never production, the confirmed database name, and a local (or the named preview) host", () => {
    expect(() => assertDemoTarget({ url, expectDb: "rvdev", env: {} as never })).toThrow(/DEMO_MODE=1 is not set/);
    expect(() => assertDemoTarget({ url, expectDb: "rvdev", env: { DEMO_MODE: "1", VERCEL_ENV: "production" } as never })).toThrow(/production/);
    expect(() => assertDemoTarget({ url, expectDb: "other", env: { DEMO_MODE: "1" } as never })).toThrow(/you confirmed "other"/);
    expect(() => assertDemoTarget({ url: "postgresql://u:p@ep-cool-darkness-123456.us-east-2.aws.neon.tech/neondb", expectDb: "neondb", env: { DEMO_MODE: "1" } as never })).toThrow(/not on this computer/);
    expect(assertDemoTarget({ url, expectDb: "rvdev", env: { DEMO_MODE: "1" } as never })).toBe("rvdev");
  });
});

describe("the seed and its removal", () => {
  it("adds the plan's records once (a second run replaces its own), all sample rows flagged, no certificate file", async () => {
    const { pg } = await migratedClone();
    const plan = studentDemoPlan();
    const first = await seedStudentDemo(pg, { now: Date.parse("2026-12-01T06:00:00Z") });
    expect(Object.keys(first.passwords)).toHaveLength(plan.users);
    await seedStudentDemo(pg, { now: Date.parse("2026-12-01T06:00:00Z") }); // repeat: same amounts, no duplicates
    expect(await count(pg, "select count(*)::int n from users where lower(email) = any($1::text[])", [STUDENT_DEMO_EMAILS])).toBe(plan.users);
    expect(await count(pg, "select count(*)::int n from projects where is_demo")).toBe(plan.projects);
    expect(await count(pg, "select count(*)::int n from project_steps")).toBe(plan.steps);
    expect(await count(pg, "select count(*)::int n from school_kits where is_demo and school_udise = $1", [DEMO_UDISE])).toBe(plan.kits);
    expect(await count(pg, "select count(*)::int n from clubs where is_demo")).toBe(plan.clubs);
    expect(await count(pg, "select count(*)::int n from competitions where is_demo")).toBe(plan.competitions);
    expect(await count(pg, "select count(*)::int n from certificates where is_demo and data is null and file_name is null")).toBe(plan.certificates);
    expect(await count(pg, "select count(*)::int n from certificates where not is_demo or data is not null")).toBe(0);
    expect(await count(pg, "select count(*)::int n from portfolio_items where is_demo and data is null")).toBe(plan.portfolio);
    // the accounts can sign in (verified e-mail), are marked as demo in their profile, and are students and mentors only
    const roles = (await pg.query("select role, email_verification, profile->>'demo' as demo from users where lower(email) = any($1::text[]) order by role", [STUDENT_DEMO_EMAILS])).rows as any[];
    expect(roles.map((r) => [r.role, r.email_verification, r.demo])).toEqual([["ME", "email", "true"], ["ME", "email", "true"], ["ST", "email", "true"], ["ST", "email", "true"]]);
    await pg.close();
  });

  it("removal takes only the sample records: a real student, project, club, competition and certificate stay", async () => {
    const { pg } = await migratedClone();
    await seedStudentDemo(pg);
    const real = Number(((await pg.query("insert into users (full_name, email, role, password_hash) values ('Real Student', 'real@example.test', 'ST', 'x') returning id")).rows[0] as { id: number }).id);
    await pg.query("insert into projects (title) values ('Real project')");
    await pg.query("insert into clubs (name) values ('Real club')");
    await pg.query("insert into competitions (name, starts_on) values ('Real league', '2026-12-10')");
    await pg.query("insert into certificates (user_id, title, file_name, mime, byte_size, file_sha256, data) values ($1, 'Real certificate', 'c.pdf', 'application/pdf', 1, $2, '\\x41')", [real, "a".repeat(64)]);
    await pg.query("BEGIN");
    const r = await removeStudentDemo(pg);
    await pg.query("COMMIT");
    expect(r).toMatchObject({ users: 4, projects: studentDemoPlan().projects, clubs: studentDemoPlan().clubs, competitions: studentDemoPlan().competitions });
    expect((await pg.query("select title from projects")).rows.map((x: any) => x.title)).toEqual(["Real project"]);
    expect((await pg.query("select name from clubs")).rows.map((x: any) => x.name)).toEqual(["Real club"]);
    expect((await pg.query("select title from certificates")).rows.map((x: any) => x.title)).toEqual(["Real certificate"]);
    expect(await count(pg, "select count(*)::int n from users where id = $1", [real])).toBe(1);
    expect(await count(pg, "select count(*)::int n from school_kits")).toBe(0);
    await pg.close();
  });
});
