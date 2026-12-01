// The Student Dashboard's records (src/lib/student/records.ts) on a real migrated database (PGlite, in memory): each student sees
// only their own rows, projects follow the class and the school's kits, sample rows follow the visibility rule and give way to
// real ones, results stay hidden until published, and ticking a step writes only the student's own progress.
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import type { PGlite } from "@electric-sql/pglite";
import { migratedClone } from "./helpers/migratedClone";
import * as R from "../src/lib/student/records";

let pg: PGlite;
const q = async (sql: string, params: unknown[] = []) => (await pg.query(sql, params as never)).rows as any[];
const one = async (sql: string, params: unknown[] = []) => (await q(sql, params))[0];
const SHOW = { showSamples: true, site: "https://site.example/", projectsPath: "/projects/" };
const HIDE = { ...SHOW, showSamples: false };
const UDISE = "28000000999";

async function user(name: string, role: string, profile: Record<string, unknown> = {}) {
  return Number((await one(
    "INSERT INTO users (full_name, email, role, password_hash, profile, email_verification, age_category) VALUES ($1, $2, $3, 'x', $4::jsonb, 'email', 'adult') RETURNING id",
    [name, `${name.toLowerCase().replace(/\s+/g, ".")}@example.test`, role, JSON.stringify(profile)])).id);
}
async function project(title: string, classes: string[], kits: string[], steps: string[], extra: { demo?: boolean; active?: boolean; catalogue?: number } = {}) {
  const id = Number((await one("INSERT INTO projects (title, summary, class_levels, kits, is_demo, is_active, catalogue_post_id) VALUES ($1, 'S', $2::text[], $3::text[], $4, $5, $6) RETURNING id",
    [title, classes, kits, extra.demo === true, extra.active !== false, extra.catalogue ?? null])).id);
  const stepIds: number[] = [];
  for (const [i, s] of steps.entries()) stepIds.push(Number((await one("INSERT INTO project_steps (project_id, position, title) VALUES ($1, $2, $3) RETURNING id", [id, i + 1, s])).id));
  return { id, stepIds };
}
const tick = (userId: number, stepId: number, at = "2026-11-20T10:00:00Z") => q("INSERT INTO student_project_progress (user_id, step_id, completed_at) VALUES ($1, $2, $3)", [userId, stepId, at]);
const ref = (id: number, className: string | null = "Class 9–10", udise: string | null = UDISE): R.StudentRef => ({ id, className, udise });
const db = () => pg as never;

beforeEach(async () => { ({ pg } = await migratedClone()); vi.spyOn(console, "error").mockImplementation(() => {}); });
afterEach(async () => { vi.restoreAllMocks(); await pg.close(); });

describe("studentRefOf: the class and UDISE code come from the student's own profile, checked", () => {
  it("keeps a valid class and an 11-digit UDISE code; anything else counts as not given", () => {
    expect(R.studentRefOf(7, { class: "Class 9–10", udise: "28000000101" })).toEqual({ id: 7, className: "Class 9–10", udise: "28000000101" });
    expect(R.studentRefOf(7, { class: "  ", udise: "2800000010" })).toEqual({ id: 7, className: null, udise: null });
    expect(R.studentRefOf(7, { class: ["x"], udise: 28000000101 })).toEqual({ id: 7, className: null, udise: null });
    expect(R.studentRefOf(7, null)).toEqual({ id: 7, className: null, udise: null });
  });
});

describe("projects: matched to the class and the school's kits, with the student's own progress", () => {
  it("shows the projects for the class (not another class's, not archived ones), with steps, progress, status and the kit check", async () => {
    const asha = await user("Asha", "ST"), ravi = await user("Ravi", "ST");
    const line = await project("Line follower", ["Class 9–10"], ["Arduino Uno", "IR sensor"], ["Build", "Wire", "Code"], { catalogue: 12 });
    const bin = await project("Smart bin", ["Class 9–10", "Class 11–12"], ["Arduino Uno", "Servo"], ["One", "Two"]);
    await project("Robot arm", ["Polytechnic"], [], ["Print"]);
    await project("Old project", ["Class 9–10"], [], ["Gone"], { active: false });
    await q("INSERT INTO school_kits (school_udise, kit_name, quantity) VALUES ($1, 'Arduino Uno', 5), ($1, ' ir SENSOR ', 2), ($1, 'Servo', 0)", [UDISE]);
    await tick(asha, line.stepIds[0], "2026-11-01T10:00:00Z");
    await tick(asha, line.stepIds[1], "2026-11-03T10:00:00Z");
    await tick(ravi, line.stepIds[0]); // another student's progress never shows up for Asha
    const list = await R.loadProjects(db(), ref(asha), SHOW);
    expect(list.map((p) => p.title)).toEqual(["Line follower", "Smart bin"]); // in progress first
    const [l, b] = list;
    expect(l).toMatchObject({ status: "in_progress", done: 2, total: 3, percent: 67, startedAt: "2026-11-01T10:00:00.000Z", completedAt: null, forYourClass: true,
      catalogueUrl: "https://site.example/projects/?project=12", kitCheck: { state: "ready", missing: [] } });
    expect(l.steps.map((s) => s.done)).toEqual([true, true, false]);
    expect(b).toMatchObject({ status: "not_started", done: 0, percent: 0, kitCheck: { state: "missing", missing: ["Servo"] } }); // quantity 0 = not there
    // Ravi sees his own one step, not Asha's two
    expect((await R.loadProjects(db(), ref(ravi), SHOW))[0]).toMatchObject({ title: "Line follower", done: 1 });
  });

  it("completed when every step is ticked; a project with progress stays after the class changes (marked as from an earlier class)", async () => {
    const asha = await user("Asha", "ST");
    const p = await project("Line follower", ["Class 9–10"], [], ["A", "B"]);
    await tick(asha, p.stepIds[0], "2026-11-01T10:00:00Z");
    await tick(asha, p.stepIds[1], "2026-11-05T10:00:00Z");
    const [x] = await R.loadProjects(db(), ref(asha, "Class 11–12"), SHOW);
    expect(x).toMatchObject({ status: "completed", percent: 100, completedAt: "2026-11-05T10:00:00.000Z", forYourClass: false, kitCheck: { state: "none" } });
  });

  it("the kit check says when it cannot tell: no UDISE code, or no kits listed for the school", async () => {
    const asha = await user("Asha", "ST");
    await project("Line follower", ["Class 9–10"], ["Arduino Uno"], ["A"]);
    expect((await R.loadProjects(db(), ref(asha, "Class 9–10", null), SHOW))[0].kitCheck).toEqual({ state: "unknown", missing: [], reason: "no-udise" });
    expect((await R.loadProjects(db(), ref(asha), SHOW))[0].kitCheck).toEqual({ state: "unknown", missing: [], reason: "no-kits" });
  });

  it("no class in the profile: no class projects (only ones the student already worked on)", async () => {
    const asha = await user("Asha", "ST");
    await project("Line follower", ["Class 9–10"], [], ["A"]);
    expect(await R.loadProjects(db(), ref(asha, null), SHOW)).toEqual([]);
  });

  it("sample projects show only where samples may, and real projects replace them", async () => {
    const asha = await user("Asha", "ST");
    await project("Sample bot", ["Class 9–10"], [], ["A"], { demo: true });
    expect((await R.loadProjects(db(), ref(asha), SHOW)).map((p) => [p.title, p.isDemo])).toEqual([["Sample bot", true]]);
    expect(await R.loadProjects(db(), ref(asha), HIDE)).toEqual([]);
    await project("Real bot", ["Class 9–10"], [], ["A"]);
    expect((await R.loadProjects(db(), ref(asha), SHOW)).map((p) => p.title)).toEqual(["Real bot"]);
  });
});

describe("ticking a step (setStepDone)", () => {
  it("writes and removes only the student's own progress row, and returns the new figures", async () => {
    const asha = await user("Asha", "ST"), ravi = await user("Ravi", "ST");
    const p = await project("Line follower", ["Class 9–10"], [], ["A", "B"]);
    await tick(ravi, p.stepIds[0]);
    expect(await R.setStepDone(db(), ref(asha), p.stepIds[0], true, SHOW)).toEqual({ ok: true, projectId: p.id, done: 1, total: 2, percent: 50, status: "in_progress" });
    expect(await R.setStepDone(db(), ref(asha), p.stepIds[0], true, SHOW)).toMatchObject({ done: 1 }); // twice: still one row
    expect(await R.setStepDone(db(), ref(asha), p.stepIds[1], true, SHOW)).toMatchObject({ done: 2, status: "completed", percent: 100 });
    expect(await R.setStepDone(db(), ref(asha), p.stepIds[1], false, SHOW)).toMatchObject({ done: 1, status: "in_progress" });
    expect((await q("SELECT user_id::int AS u, count(*)::int AS n FROM student_project_progress GROUP BY 1 ORDER BY 1")).map((r) => [r.u, r.n])).toEqual([[asha, 1], [ravi, 1]]);
  });

  it("not_found for a step the student can't see: another class's project, a hidden sample, an unknown id", async () => {
    const asha = await user("Asha", "ST");
    const other = await project("Arm", ["Polytechnic"], [], ["A"]);
    const sample = await project("Sample", ["Class 9–10"], [], ["A"], { demo: true });
    expect(await R.setStepDone(db(), ref(asha), other.stepIds[0], true, SHOW)).toEqual({ ok: false, reason: "not_found" });
    expect(await R.setStepDone(db(), ref(asha), sample.stepIds[0], true, HIDE)).toEqual({ ok: false, reason: "not_found" });
    expect(await R.setStepDone(db(), ref(asha), 999999, true, SHOW)).toEqual({ ok: false, reason: "not_found" });
    expect(await q("SELECT 1 FROM student_project_progress")).toEqual([]);
  });
});

describe("mentors, clubs, competitions, certificates and the portfolio: only the student's own", () => {
  async function world() {
    const asha = await user("Asha", "ST"), ravi = await user("Ravi", "ST");
    const mentor = await user("Meena Rao", "ME", { subjects: ["Robotics", "Coding"], experience: "5–15 years", hoursPerMonth: "3–5", languages: ["Telugu"] });
    const notMentor = await user("Tara Teacher", "TC");
    await q("INSERT INTO student_mentors (student_id, mentor_id, assigned_at, note) VALUES ($1, $2, '2026-11-02T10:00:00Z', 'Saturdays'), ($1, $3, now(), ''), ($4, $2, now(), '')", [asha, mentor, notMentor, ravi]);
    const club = Number((await one("INSERT INTO clubs (name, kind) VALUES ('AgriBots', 'team') RETURNING id")).id);
    const club2 = Number((await one("INSERT INTO clubs (name) VALUES ('Drone Club') RETURNING id")).id);
    await q("INSERT INTO club_members (club_id, user_id, role, joined_on, left_on, achievement) VALUES ($1, $3, 'captain', '2026-09-01', NULL, 'Led the build'), ($2, $3, 'member', '2026-06-01', '2026-08-01', ''), ($1, $4, 'member', '2026-10-01', NULL, '')", [club, club2, asha, ravi]);
    await q("INSERT INTO club_activities (club_id, title, held_on) VALUES ($1, 'Before Asha joined', '2026-08-15'), ($1, 'Demo day', '2026-10-10'), ($1, 'Fair practice', '2026-12-05'), ($2, 'Flight practice', '2026-07-01'), ($2, 'After she left', '2026-09-01')", [club, club2]);
    const done = Number((await one("INSERT INTO competitions (name, starts_on, ends_on, location, results_published_at) VALUES ('RoboCity League', '2026-11-01', '2026-11-01', 'Vijayawada', '2026-11-03T10:00:00Z') RETURNING id")).id);
    const unpublished = Number((await one("INSERT INTO competitions (name, starts_on) VALUES ('Science Fair', '2026-11-20') RETURNING id")).id);
    const soon = Number((await one("INSERT INTO competitions (name, starts_on, ends_on) VALUES ('ATL Marathon', '2026-12-10', '2026-12-30') RETURNING id")).id);
    await q("INSERT INTO competition_entries (competition_id, user_id, team_name, result, achievement) VALUES ($1, $4, 'AgriBots', 'runner_up', 'Best sensors'), ($2, $4, '', 'winner', 'Secret until published'), ($3, $4, 'AgriBots', NULL, ''), ($1, $5, 'Other', 'winner', '')", [done, unpublished, soon, asha, ravi]);
    const pdf = Buffer.from("%PDF-1.4 real");
    await q(`INSERT INTO certificates (user_id, title, issuer, issued_on, competition_id, file_name, mime, byte_size, file_sha256, data) VALUES ($1, 'Runner-up', 'RoboCity League', '2026-11-04', $2, 'cert.pdf', 'application/pdf', $3, $4, $5)`,
      [asha, done, pdf.length, "a".repeat(64), pdf]);
    await q("INSERT INTO certificates (user_id, title, issuer, issued_on, club_id, is_demo) VALUES ($1, 'Sample club certificate', 'School', '2026-11-05', $2, true)", [asha, club]);
    await q(`INSERT INTO certificates (user_id, title, issuer, file_name, mime, byte_size, file_sha256, data) VALUES ($1, 'Ravi only', 'X', 'r.pdf', 'application/pdf', $2, $3, $4)`, [ravi, pdf.length, "b".repeat(64), pdf]);
    return { asha, ravi, mentor, club, club2, done, unpublished, soon };
  }

  it("mentors: only accounts with the mentor role; their name and what they offer, never an email or phone", async () => {
    const w = await world();
    const list = await R.loadMentors(db(), ref(w.asha), SHOW);
    expect(list).toEqual([{ id: w.mentor, name: "Meena Rao", subjects: ["Robotics", "Coding"], experience: "5–15 years", hours: "3–5", languages: ["Telugu"], assignedAt: "2026-11-02T10:00:00.000Z", note: "Saturdays", isDemo: false }]);
    expect(JSON.stringify(list)).not.toMatch(/@|example\.test|mobile/);
  });

  it("clubs: current first, then the history; activities only while the student was a member; club certificates attached", async () => {
    const w = await world();
    const certs = await R.loadCertificates(db(), ref(w.asha), SHOW);
    const clubs = await R.loadClubs(db(), ref(w.asha), SHOW, certs, "2026-12-01");
    expect(clubs.map((c) => [c.name, c.current, c.role])).toEqual([["AgriBots", true, "captain"], ["Drone Club", false, "member"]]);
    expect(clubs[0].activities.map((a) => [a.title, a.upcoming])).toEqual([["Fair practice", true], ["Demo day", false]]);
    expect(clubs[1].activities.map((a) => a.title)).toEqual(["Flight practice"]);
    expect(clubs[0]).toMatchObject({ achievement: "Led the build", joinedOn: "2026-09-01", leftOn: null });
    expect(clubs[1]).toMatchObject({ leftOn: "2026-08-01" });
    // the real certificate exists, so the sample one is not shown (real data wins), and none is linked to the club
    expect(clubs[0].certificates).toEqual([]);
  });

  it("competitions: status from the dates; result and achievement only once results are published", async () => {
    const w = await world();
    const certs = await R.loadCertificates(db(), ref(w.asha), SHOW);
    const list = await R.loadCompetitions(db(), ref(w.asha), SHOW, certs, "2026-12-01");
    expect(list.map((c) => [c.name, c.status, c.resultsPublished, c.result, c.achievement])).toEqual([
      ["ATL Marathon", "upcoming", false, null, ""],
      ["Science Fair", "completed", false, null, ""], // the stored 'winner' and its achievement stay hidden
      ["RoboCity League", "completed", true, "Runner-up", "Best sensors"],
    ]);
    expect(list[2].certificates.map((c) => c.title)).toEqual(["Runner-up"]);
    expect(JSON.stringify(list)).not.toContain("Secret until published");
    expect((await R.loadCompetitions(db(), ref(w.asha), SHOW, [], "2026-11-01")).find((c) => c.name === "RoboCity League")?.status).toBe("ongoing");
  });

  it("clubs: a membership whose last day is still ahead (recorded in advance) is current until then", async () => {
    const w = await world();
    const coding = Number((await one("INSERT INTO clubs (name) VALUES ('Coding Club') RETURNING id")).id);
    await q("INSERT INTO club_members (club_id, user_id, role, joined_on, left_on) VALUES ($1, $2, 'member', '2026-10-15', '2026-12-20')", [coding, w.asha]);
    await q("INSERT INTO club_activities (club_id, title, held_on) VALUES ($1, 'Hackathon', '2026-12-10'), ($1, 'After term', '2027-01-05')", [coding]);
    const now = await R.loadClubs(db(), ref(w.asha), SHOW, [], "2026-12-01");
    expect(now.map((c) => [c.name, c.current])).toEqual([["AgriBots", true], ["Coding Club", true], ["Drone Club", false]]);
    expect(now[1]).toMatchObject({ leftOn: "2026-12-20" });
    expect(now[1].activities.map((a) => [a.title, a.upcoming])).toEqual([["Hackathon", true]]); // nothing after the last day
    expect((await R.loadClubs(db(), ref(w.asha), SHOW, [], "2026-12-20")).find((c) => c.name === "Coding Club")?.current).toBe(true); // the last day itself
    const later = await R.loadClubs(db(), ref(w.asha), SHOW, [], "2026-12-21");
    expect(later.map((c) => [c.name, c.current])).toEqual([["AgriBots", true], ["Coding Club", false], ["Drone Club", false]]);
  });

  it("competitions: a publish time still in the future is a scheduled release, so neither the result nor that time shows before it", async () => {
    const w = await world();
    const cup = Number((await one("INSERT INTO competitions (name, starts_on, results_published_at) VALUES ('Future Cup', '2026-11-25', now() + interval '1 day') RETURNING id")).id);
    await q("INSERT INTO competition_entries (competition_id, user_id, team_name, result, achievement) VALUES ($1, $2, 'AgriBots', 'winner', 'Too early to tell')", [cup, w.asha]);
    const before = (await R.loadCompetitions(db(), ref(w.asha), SHOW, [], "2026-12-01")).find((c) => c.name === "Future Cup")!;
    expect([before.resultsPublished, before.resultsPublishedAt, before.result, before.achievement]).toEqual([false, null, null, ""]);
    expect(JSON.stringify(before)).not.toContain("Too early");
    await q("UPDATE competitions SET results_published_at = now() - interval '1 minute' WHERE id = $1", [cup]);
    const after = (await R.loadCompetitions(db(), ref(w.asha), SHOW, [], "2026-12-01")).find((c) => c.name === "Future Cup")!;
    expect([after.resultsPublished, after.result, after.achievement]).toEqual([true, "Winner", "Too early to tell"]);
  });

  it("recent activity: the student's real ideas replace sample ones, as on every other page", async () => {
    const w = await world();
    const idea = (title: string, demo: boolean) => q(
      "INSERT INTO cw_contributions (user_id, contributor_name, contributor_type, kind, original, proposed, is_demo) VALUES ($1, 'Asha', 'ST', 'New idea', $2::jsonb, $2::jsonb, $3)",
      [w.asha, JSON.stringify({ title }), demo]);
    await idea("Sample idea", true);
    expect((await R.loadContributionActivity(db(), ref(w.asha), SHOW)).map((x) => [x.title, x.isDemo])).toEqual([["Sample idea", true]]);
    expect(await R.loadContributionActivity(db(), ref(w.asha), HIDE)).toEqual([]);
    await idea("My real idea", false);
    expect((await R.loadContributionActivity(db(), ref(w.asha), SHOW)).map((x) => [x.title, x.isDemo])).toEqual([["My real idea", false]]);
  });

  it("certificates: the student's own, newest first, never the file; sample ones only without real ones and only where samples show", async () => {
    const w = await world();
    const list = await R.loadCertificates(db(), ref(w.asha), SHOW);
    expect(list.map((c) => [c.title, c.isDemo, c.downloadUrl, c.fileType])).toEqual([["Runner-up", false, expect.stringMatching(/^\/api\/student\/certificates\/\d+$/), "PDF"]]);
    expect(JSON.stringify(list)).not.toContain("real");
    await q("DELETE FROM certificates WHERE NOT is_demo AND user_id = $1", [w.asha]);
    expect((await R.loadCertificates(db(), ref(w.asha), SHOW)).map((c) => [c.title, c.isDemo])).toEqual([["Sample club certificate", true]]);
    expect(await R.loadCertificates(db(), ref(w.asha), HIDE)).toEqual([]);
    expect((await R.loadCertificates(db(), ref(w.ravi), SHOW)).map((c) => c.title)).toEqual(["Ravi only"]);
  });

  it("portfolio: portfolio items plus the student's own PUBLISHED ideas and their attachments", async () => {
    const w = await world();
    await q("INSERT INTO portfolio_items (user_id, kind, title, link_url) VALUES ($1, 'work_sample', 'Robot video', 'https://video.example/1')", [w.asha]);
    const doc = Buffer.from("%PDF-1.4 doc");
    await q("INSERT INTO portfolio_items (user_id, kind, title, file_name, mime, byte_size, file_sha256, data) VALUES ($1, 'document', 'Report', 'report.pdf', 'application/pdf', $2, $3, $4)", [w.asha, doc.length, "c".repeat(64), doc]);
    await q("INSERT INTO portfolio_items (user_id, kind, title, link_url) VALUES ($1, 'work_sample', 'Ravi video', 'https://video.example/2')", [w.ravi]);
    const items = await R.loadPortfolioItems(db(), ref(w.asha), SHOW);
    expect(items.workSamples.map((x) => [x.title, x.href, x.external, x.downloadUrl])).toEqual([["Robot video", "https://video.example/1", true, null]]);
    expect(items.documents.map((x) => [x.title, x.fileName, x.fileType, x.size, x.downloadUrl])).toEqual([["Report", "report.pdf", "PDF", doc.length, expect.stringMatching(/^\/api\/student\/portfolio\/\d+$/)]]);
  });
});

describe("before migration 034: every read is empty and the log names the migration once (no SQL, no ids)", () => {
  it("each loader answers an empty list on a database at 033", async () => {
    await pg.close();
    ({ pg } = await migratedClone((id) => id <= "033"));
    const err = vi.spyOn(console, "error").mockImplementation(() => {});
    const s = ref(1);
    expect(await R.loadProjects(db(), s, SHOW)).toEqual([]);
    expect(await R.loadMentors(db(), s, SHOW)).toEqual([]);
    expect(await R.loadClubs(db(), s, SHOW)).toEqual([]);
    expect(await R.loadCompetitions(db(), s, SHOW)).toEqual([]);
    expect(await R.loadCertificates(db(), s, SHOW)).toEqual([]);
    expect((await R.loadPortfolioItems(db(), s, SHOW)).documents).toEqual([]);
    const lines = err.mock.calls.map((c) => String(c[0]));
    expect(lines.length).toBeGreaterThan(0);
    for (const l of lines) { expect(l).toMatch(/migration 034/); expect(l).not.toMatch(/SELECT|FROM|\$1/); }
  });
});
