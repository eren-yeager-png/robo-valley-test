// The Student Dashboard's analytics and notices (src/lib/student/analytics.ts) and the sample PDF (samplePdf.ts): pure functions over
// the student's own records. Every figure must be traceable to a record; days are calendar days in India.
import { describe, expect, it } from "vitest";
import * as A from "../src/lib/student/analytics";
import type { CertificateView, ClubView, CompetitionView, ProjectView } from "../src/lib/student/records";
import { SAMPLE_WATERMARK, samplePdf } from "../src/lib/student/samplePdf";

const TODAY = "2026-12-01"; // a Tuesday
const step = (id: number, position: number, done: string | null) => ({ id, position, title: `Step ${position}`, detail: "", done: done !== null, completedAt: done });
const project = (id: number, title: string, steps: ReturnType<typeof step>[], extra: Partial<ProjectView> = {}): ProjectView => {
  const done = steps.filter((s) => s.done).length;
  const status = steps.length && done === steps.length ? "completed" : done ? "in_progress" : "not_started";
  const times = steps.map((s) => s.completedAt).filter(Boolean).sort() as string[];
  return { id, title, summary: "", kits: [], kitCheck: { state: "none", missing: [] }, steps, done, total: steps.length, percent: steps.length ? Math.round((done * 100) / steps.length) : 0,
    status, startedAt: times[0] ?? null, completedAt: status === "completed" ? times[times.length - 1] : null, addedAt: "2026-10-01T00:00:00.000Z", forYourClass: true, catalogueUrl: null, isDemo: false, ...extra };
};
const cert = (id: number, title: string, issuedOn: string, extra: Partial<CertificateView> = {}): CertificateView =>
  ({ id, title, issuer: "RoboValley", issuedOn, clubId: null, competitionId: null, projectId: null, fileType: "PDF", downloadUrl: `/api/student/certificates/${id}`, isDemo: false, ...extra });
const club = (extra: Partial<ClubView>): ClubView => ({ id: 1, name: "AgriBots", kind: "team", description: "", role: "member", joinedOn: "2026-10-01", leftOn: null, current: true, achievement: "", activities: [], certificates: [], isDemo: false, ...extra });
const comp = (extra: Partial<CompetitionView>): CompetitionView => ({ id: 1, name: "RoboCity League", startsOn: "2026-11-10", endsOn: null, location: "Vijayawada", status: "completed", teamName: "AgriBots",
  registeredAt: "2026-10-20T05:00:00.000Z", resultsPublished: false, resultsPublishedAt: null, result: null, achievement: "", certificates: [], isDemo: false, ...extra });
const empty: A.StudentRecords = { projects: [], clubs: [], competitions: [], certificates: [], mentors: [], contributions: [] };

describe("calendar days in India", () => {
  it("a timestamp late in the UTC day is already the next day in India; weeks start on Monday", () => {
    expect(A.dayOf("2026-11-30T20:00:00.000Z")).toBe("2026-12-01");
    expect(A.dayOf("2026-11-30")).toBe("2026-11-30");
    expect(A.mondayOf(TODAY)).toBe("2026-11-30");
    expect(A.mondayOf("2026-11-29")).toBe("2026-11-23"); // a Sunday belongs to the week before
    expect(A.addDays("2026-12-31", 1)).toBe("2027-01-01");
  });
});

describe("series", () => {
  it("dailyGrid: 12 whole weeks ending with this one, counts per day, the days after today marked as future", () => {
    const grid = A.dailyGrid(["2026-12-01", "2026-12-01", "2026-11-03", "2026-01-01"], TODAY);
    expect(grid).toHaveLength(84);
    expect(grid[0].day).toBe("2026-09-14");
    expect(grid[83].day).toBe("2026-12-06");
    expect(grid.find((c) => c.day === "2026-12-01")).toEqual({ day: "2026-12-01", count: 2, future: false });
    expect(grid.find((c) => c.day === "2026-11-03")?.count).toBe(1);
    expect(grid.filter((c) => c.future).map((c) => c.day)).toEqual(["2026-12-02", "2026-12-03", "2026-12-04", "2026-12-05", "2026-12-06"]);
    expect(grid.reduce((n, c) => n + c.count, 0)).toBe(3); // the January day is outside the 12 weeks
  });

  it("weeklyCounts and activeDaysPerWeek: per week, oldest first; distinct days for the active count", () => {
    const days = ["2026-11-30", "2026-11-30", "2026-12-01", "2026-11-25", "2026-09-14", "2026-09-13", "2026-12-02"];
    const weekly = A.weeklyCounts(days, TODAY);
    expect(weekly).toHaveLength(12);
    expect(weekly[0]).toEqual({ weekStart: "2026-09-14", value: 1 }); // 13 Sep is before the window, 2 Dec is after today
    expect(weekly[10]).toEqual({ weekStart: "2026-11-23", value: 1 });
    expect(weekly[11]).toEqual({ weekStart: "2026-11-30", value: 3 });
    expect(A.activeDaysPerWeek(days, TODAY)[11]).toEqual({ weekStart: "2026-11-30", value: 2 });
  });
});

describe("activity history and summary", () => {
  const records: A.StudentRecords = {
    ...empty,
    projects: [
      project(1, "Line follower", [step(11, 1, "2026-10-01T05:00:00.000Z"), step(12, 2, "2026-10-05T05:00:00.000Z")]),
      project(2, "Smart bin", [step(21, 1, "2026-11-28T05:00:00.000Z"), step(22, 2, null), step(23, 3, null), step(24, 4, null)]),
      project(3, "Obstacle robot", [step(31, 1, null)]),
    ],
    clubs: [club({ activities: [{ id: 5, title: "Demo day", heldOn: "2026-11-15", detail: "", upcoming: false }, { id: 6, title: "Fair practice", heldOn: "2026-12-05", detail: "", upcoming: true }] })],
    competitions: [comp({ resultsPublished: true, resultsPublishedAt: "2026-11-12T05:00:00.000Z", result: "Runner-up", achievement: "Best sensors" }), comp({ id: 2, name: "ATL Marathon", status: "upcoming", startsOn: "2026-12-10" })],
    certificates: [cert(9, "Runner-up", "2026-11-13")],
  };

  it("activityEvents: everything that happened, newest first; an upcoming activity is not history", () => {
    const ev = A.activityEvents(records, TODAY);
    expect(ev[0]).toMatchObject({ kind: "step", title: "Completed step 1: Step 1", detail: "Smart bin", day: "2026-11-28" });
    expect(ev.map((e) => e.kind)).toContain("project");
    expect(ev.find((e) => e.kind === "project")).toMatchObject({ title: "Finished the project Line follower", day: "2026-10-05" });
    expect(ev.some((e) => e.title.includes("Fair practice"))).toBe(false);
    expect(ev.find((e) => e.kind === "result")).toMatchObject({ title: "Runner-up in RoboCity League", detail: "Best sensors" });
    for (let i = 1; i < ev.length; i++) expect(ev[i - 1].day >= ev[i].day).toBe(true);
  });

  it("homeSummary: progress across the projects the student started, and the counts", () => {
    expect(A.homeSummary(records)).toEqual({
      progress: { percent: 50, done: 3, total: 6, started: 2 }, activeProjects: 1, completedProjects: 1, stepsCompleted: 3,
      clubs: { current: 1, total: 1 }, competitions: { entered: 2, upcoming: 1, podiums: 1 }, certificates: 1, includesSamples: false,
    });
    expect(A.homeSummary({ ...records, certificates: [cert(9, "x", "2026-11-13", { isDemo: true })] }).includesSamples).toBe(true);
    expect(A.homeSummary(empty).progress).toEqual({ percent: 0, done: 0, total: 0, started: 0 });
  });

  it("studentNotices: coming up in the next 2 weeks first (soonest first), then the last 90 days newest first", () => {
    const notices = A.studentNotices({
      ...records,
      projects: [...records.projects, project(4, "Plant alarm", [step(41, 1, null)], { addedAt: "2026-11-25T05:00:00.000Z" })],
      mentors: [{ id: 3, name: "Ravi Kumar", subjects: ["Robotics"], experience: "", hours: "", languages: [], assignedAt: "2026-11-20T05:00:00.000Z", note: "", isDemo: false }],
      contributions: [{ id: 1031, title: "Soil sensor", status: "published", submittedAt: "2026-11-01T05:00:00.000Z", publishedAt: "2026-11-26T05:00:00.000Z", updatedAt: null, isDemo: false },
        { id: 1032, title: "Old idea", status: "rejected", submittedAt: "2026-06-01T05:00:00.000Z", publishedAt: null, updatedAt: "2026-06-02T05:00:00.000Z", isDemo: false }],
    }, TODAY);
    expect(notices.map((n) => [n.upcoming, n.title])).toEqual([
      [true, "AgriBots: Fair practice"],
      [true, "ATL Marathon starts"],
      [false, "Your idea is published: Soil sensor"],
      [false, "New project for your class: Plant alarm"],
      [false, "Ravi Kumar is now your mentor"],
      [false, "Your certificate is ready: Runner-up"],
      [false, "Results are out for RoboCity League"],
    ]); // the June rejection is older than 90 days; Obstacle robot was added in October (older than 30 days)
  });
});

describe("the sample PDF (a sample certificate's download)", () => {
  it("is a valid one-page PDF that says SAMPLE – NOT A VALID CERTIFICATE, in the banner and across the page", () => {
    const pdf = samplePdf({ kind: "certificate", title: "Runner-up (RoboCity) \\ 2026", name: "Ananya Reddy", issuer: "RoboCity League", date: "4 November 2026" });
    const text = pdf.toString("latin1");
    expect(text.startsWith("%PDF-1.4\n")).toBe(true);
    expect(text.trimEnd().endsWith("%%EOF")).toBe(true);
    const watermark = "SAMPLE \x96 NOT A VALID CERTIFICATE"; // the en dash in WinAnsiEncoding
    expect(SAMPLE_WATERMARK).toBe("SAMPLE – NOT A VALID CERTIFICATE");
    expect(text.split(`(${watermark})`).length - 1).toBeGreaterThanOrEqual(3); // diagonal, banner, document title
    expect(text).toContain("(Runner-up \\(RoboCity\\) \\\\ 2026)"); // brackets and backslashes escaped
    expect(text).toContain("Presented to Ananya Reddy");
    expect(text).toContain("This is not a certificate");
    // the cross-reference table points at every object
    const xref = Number(text.match(/startxref\n(\d+)\n/)![1]);
    expect(text.slice(xref, xref + 4)).toBe("xref");
    const offsets = [...text.slice(xref).matchAll(/^(\d{10}) 00000 n $/gm)].map((m) => Number(m[1]));
    expect(offsets).toHaveLength(8);
    offsets.forEach((off, i) => expect(text.slice(off, off + 40)).toMatch(new RegExp(`^${i + 1} 0 obj\\n<< `)));
  });

  it("a sample document says it is made-up content; characters Helvetica cannot draw become ?", () => {
    const text = samplePdf({ kind: "document", title: "బాట్ log", name: "Kiran", issuer: "RoboValley", date: "1 December 2026" }).toString("latin1");
    expect(text).toContain("(Sample document)");
    expect(text).toContain(`(${"?".repeat(Array.from("బాట్").length)} log)`);
    expect(text).toContain("Made-up content, not a real document.");
  });
});
