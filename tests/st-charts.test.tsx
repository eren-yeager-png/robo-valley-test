// "Your progress" (st-charts) on the Student Portal home: what it shows for a new student, partial progress, all completed, with
// certificates and with no achievements; that every figure comes from the student's records through the existing rules (no
// hardcoded or made-up numbers); its links, accessibility and scoped styles. The same section on real seeded records, for two
// students who never see each other's figures: tests/student-dashboard-pages.test.tsx.
import { readFileSync, existsSync } from "node:fs";
import { renderToStaticMarkup } from "react-dom/server";
import { describe, expect, it } from "vitest";
import StCharts from "../src/app/dashboard/_student/st-charts/StCharts";
import { agoText, currentProject, daysFrom, milestonesOf, progressModel } from "../src/app/dashboard/_student/st-charts/stChartsModel";
import { activityEvents, homeSummary, type ActivityEvent, type StudentRecords } from "../src/lib/student/analytics";
import type { CertificateView, CompetitionView, ProjectView } from "../src/lib/student/records";

const TODAY = "2026-12-03";
const esc = (s: string) => s.replace(/&/g, "&amp;").replace(/'/g, "&#x27;").replace(/"/g, "&quot;");

/** A project as records.ts returns it: `doneOn` holds the day each ticked step was ticked, in order. */
function project(id: number, title: string, total: number, doneOn: string[] = []): ProjectView {
  const steps = Array.from({ length: total }, (_, i) => ({
    id: id * 100 + i + 1, position: i + 1, title: `${title}: step ${i + 1}`, detail: "", done: i < doneOn.length, completedAt: i < doneOn.length ? `${doneOn[i]}T06:00:00.000Z` : null,
  }));
  const done = doneOn.length;
  const status = total > 0 && done === total ? "completed" : done > 0 ? "in_progress" : "not_started";
  return {
    id, title, summary: "", kits: [], kitCheck: { state: "none", missing: [] }, steps, done, total, percent: total ? Math.round((done * 100) / total) : 0, status,
    startedAt: steps[0]?.completedAt ?? null, completedAt: status === "completed" ? steps[total - 1].completedAt : null, addedAt: null, forYourClass: true, catalogueUrl: null, isDemo: false,
  };
}
const certificate = (id: number, title: string, issuedOn: string): CertificateView => ({
  id, title, issuer: "RoboValley", issuedOn, clubId: null, competitionId: null, projectId: null, fileType: "PDF", downloadUrl: `/api/student/certificates/${id}`, isDemo: false,
});
const records = (projects: ProjectView[], certificates: CertificateView[] = [], competitions: CompetitionView[] = []): StudentRecords =>
  ({ projects, clubs: [], competitions, certificates, mentors: [], contributions: [] });

/** What the home page passes, worked out the way pages.tsx does (the same functions and the same one-line achievement rule). */
function props(r: StudentRecords) {
  const events = activityEvents(r, TODAY);
  return {
    summary: homeSummary(r), projects: r.projects, lastActivity: events[0], today: TODAY,
    achievement: events.find((e) => e.kind === "certificate" || e.kind === "result" || e.kind === "project") ?? null,
  };
}
const render = (r: StudentRecords) => renderToStaticMarkup(<StCharts {...props(r)} />);

// in the order records.ts returns them: in progress first, then the ones to start, completed last
const NEW = records([project(1, "Line-follower robot", 6), project(2, "Smart dustbin", 5)]);
const PARTIAL = records(
  [project(2, "Smart dustbin", 5, ["2026-11-10", "2026-11-20"]), project(3, "Plant-watering alarm", 4), project(1, "Line-follower robot", 3, ["2026-10-01", "2026-10-08", "2026-10-15"])],
  [certificate(9, "Line-follower robot – project completed", "2026-11-25")],
);
const DONE = records([project(1, "Line-follower robot", 3, ["2026-10-01", "2026-10-08", "2026-10-15"]), project(2, "Smart dustbin", 2, ["2026-11-28", "2026-12-01"])]);
const NO_ACHIEVEMENT = records([project(2, "Smart dustbin", 6, ["2026-12-02"]), project(3, "Plant-watering alarm", 4)]);

describe("st-charts: what each kind of student sees", () => {
  it("a new student (no activity): a friendly ring at 0%, Let's get started, Start Learning to their first project, no broken charts", () => {
    const h = render(NEW);
    expect(h).toContain('aria-label="Overall progress 0 percent"');
    expect(h).not.toContain('class="st-charts__arc"'); // an empty ring: no arc at all, so no dot at 0%
    expect(h).toContain(esc("Let's get started"));
    expect(h).toContain("2 projects are waiting for you.");
    expect(h).toMatch(/<span class="st-charts__val">0<\/span><span class="st-charts__lab">Steps completed<\/span><span class="st-charts__hint">Tick a step on Projects to count it<\/span>/);
    expect(h).toMatch(/<span class="st-charts__val">0<\/span><span class="st-charts__lab">Certificates earned<\/span><span class="st-charts__hint">Earned in projects, clubs and competitions<\/span>/);
    expect(h).toContain("No activity yet: your first step will show here");
    expect(h).toMatch(/href="\/dashboard\/projects#proj-1">.*Start Learning/);
    expect(h).toContain("No achievements yet");
    expect(h).toContain("Complete your first project to earn an achievement.");
    expect(h).not.toContain("View All");
    expect(h).toContain("Start Line-follower robot");
    expect(h).toContain("<b>0 / 6</b> steps");
    expect(h).toContain('aria-current="step"'); // its first step is the one to do now
    expect(h).toContain("Start your first project today");
  });

  it("partial progress with a certificate: the existing percentage rule, real totals, the newest achievement, the next goal and its steps", () => {
    const r = PARTIAL, s = homeSummary(r);
    const h = render(r);
    expect(s.progress.percent).toBe(63); // (2 + 3) of (5 + 3) steps in the two started projects; the plant alarm is not started
    expect(h).toContain('aria-label="Overall progress 63 percent"');
    expect(h).toContain("Great progress!");
    expect(h).toContain("63% of the steps in the projects you started");
    expect(h).toMatch(/<span class="st-charts__val">5<\/span><span class="st-charts__lab">Steps completed/);
    expect(h).toMatch(/<span class="st-charts__val">1<\/span><span class="st-charts__lab">Projects finished<\/span><span class="st-charts__hint">of 3 projects<\/span>/);
    expect(h).toMatch(/<span class="st-charts__val">1<\/span><span class="st-charts__lab">Certificates earned<\/span><span class="st-charts__hint">ready to download/);
    expect(h).toContain("Certificate: Line-follower robot – project completed"); // newer (25 Nov) than the finished project (15 Oct)
    expect(h).toMatch(/href="\/dashboard\/portfolio">View All<span class="sr"> achievements in Portfolio &amp; certificates<\/span>/);
    expect(h).toContain("Finish Smart dustbin");
    expect(h).toContain("<b>2 / 5</b> steps");
    expect(h).toContain("<b>Step 3 of 5:</b> Smart dustbin: step 3");
    expect(h).toContain("Step 1: Smart dustbin: step 1, done");
    expect(h).toContain("Step 3: Smart dustbin: step 3, your next step");
    expect(h).toContain("Last active: <b>8 days ago</b>"); // the certificate, 25 Nov, is the newest thing that happened
    expect(h).toMatch(/href="\/dashboard\/projects#proj-2">.*Continue Learning/);
    expect(h).toContain(esc("You're on the right track!"));
    expect(h).toContain("3 steps left to finish Smart dustbin.");
  });

  it("all completed: 100%, Amazing work, every project finished as the next goal, See Your Projects", () => {
    const h = render(DONE);
    expect(h).toContain('aria-label="Overall progress 100 percent"');
    expect(h).toContain("Amazing work!");
    expect(h).toContain(esc("You've completed every one of your projects: 5 steps in all."));
    expect(h).toMatch(/<span class="st-charts__val">2<\/span><span class="st-charts__lab">Projects finished<\/span><span class="st-charts__hint">all 2 projects<\/span>/);
    expect(h).toContain("All your projects are finished");
    expect(h).toContain("<b>2 / 2</b> projects");
    expect(h).toContain("Finished the project Smart dustbin"); // the newest achievement: the last project finished (1 Dec)
    expect(h).toContain("<b>All 2 steps done</b>");
    expect(h).toMatch(/href="\/dashboard\/projects#proj-2">.*See Your Projects/);
    expect(h).toContain(esc("Amazing work, you've completed everything!"));
  });

  it("no achievements yet: the empty state, no View All, and everything else still shows", () => {
    const h = render(NO_ACHIEVEMENT);
    expect(h).toContain("No achievements yet");
    expect(h).not.toContain("View All");
    expect(h).toContain('aria-label="Overall progress 17 percent"'); // 1 of 6
    expect(h).toContain("Good start!"); // below 50%
    expect(h).toContain("Last active: <b>yesterday</b>");
    expect(h).toContain("Finish Smart dustbin");
  });

  it("every project started is finished but others wait: Nice work, and the next goal is to start the next one", () => {
    const h = render(records([project(3, "Plant-watering alarm", 4), project(1, "Line-follower robot", 2, ["2026-11-01", "2026-11-02"])]));
    expect(h).toContain("Nice work!");
    expect(h).toContain("Every project you started is finished.");
    expect(h).toContain("Start Plant-watering alarm");
    expect(h).toMatch(/href="\/dashboard\/projects#proj-3">.*Continue Learning/);
  });

  it("a competition result counts as an achievement, with its published date", () => {
    const result: CompetitionView = {
      id: 4, name: "RoboCity League", startsOn: "2026-11-01", endsOn: "2026-11-01", location: "Vijayawada", status: "completed", teamName: "AgriBots", registeredAt: "2026-10-20T06:00:00.000Z",
      resultsPublished: true, resultsPublishedAt: "2026-11-30T06:00:00.000Z", result: "Runner-up", achievement: "Best use of sensors", certificates: [], isDemo: false,
    };
    const h = render(records([project(2, "Smart dustbin", 5, ["2026-11-10"])], [], [result]));
    expect(h).toContain("Runner-up in RoboCity League");
    expect(h).toContain("Best use of sensors");
    expect(h).toContain("30 Nov 2026");
  });
});

describe("st-charts: no made-up numbers, real links, accessible, only its own section", () => {
  it("every figure follows the records: two different students give two different sets of numbers, and the reference design's placeholders never appear", () => {
    const a = render(PARTIAL), b = render(NO_ACHIEVEMENT);
    expect(a).toContain("63%"); expect(b).toContain("17%");
    expect(a).not.toContain("17%"); expect(b).not.toContain("63%");
    for (const h of [a, b, render(NEW), render(DONE)]) {
      for (const placeholder of ["68%", "24h", "Learning hours", "Learning Hours", "Last 12 Weeks", "Modules", "12 / 17"]) expect(h).not.toContain(placeholder);
    }
  });

  it("the heading, subtitle and note; the old heatmap and weekly charts are gone from the page (their code stays)", () => {
    const h = render(PARTIAL);
    expect(h).toContain('<section class="dsec st-charts" aria-labelledby="prog-h">');
    expect(h).toContain('<h2 id="prog-h" class="st-charts__title">Your progress</h2>');
    expect(h).toContain("Track your learning journey and achievements");
    expect(h).toContain('<span class="st-note">Built only from your own records</span>');
    for (const old of ["Show the numbers", "st-heat", "Steps completed per week", "Days active per week", "Your activity, last 12 weeks"]) expect(h).not.toContain(old);
    const views = readFileSync("src/app/dashboard/_student/views.tsx", "utf8");
    expect(views).not.toMatch(/from "\.\/charts"/);
    expect(views).toContain('<StCharts summary={s} projects={p.projects} lastActivity={p.timeline[0]} achievement={p.achievement} today={p.today} />');
    expect(existsSync("src/app/dashboard/_student/charts.tsx")).toBe(true); // removed from the UI only
  });

  it("uses only its own st-charts__ class names (plus the shared dsec, btn, sr, st-note, st-sample), so no portal-wide rule such as .rv .lbl or .rv .track can restyle it", () => {
    const classes = new Set([render(PARTIAL), render(NEW), render(DONE), render(NO_ACHIEVEMENT)].flatMap((h) => [...h.matchAll(/class="([^"]+)"/g)].flatMap((m) => m[1].split(/\s+/))));
    const shared = new Set(["dsec", "st-charts", "btn", "sr", "st-note", "st-sample", "ic-blue", "ic-teal", "ic-purple", "is-done", "is-now", "is-empty"]);
    expect([...classes].filter((c) => !c.startsWith("st-charts__") && !shared.has(c))).toEqual([]);
  });

  it("links: Continue to the current project's card, Explore to Projects, the tiles and View All to existing pages only", () => {
    const hrefs = [...render(PARTIAL).matchAll(/href="([^"]+)"/g)].map((m) => m[1]);
    expect(new Set(hrefs)).toEqual(new Set(["/dashboard/projects", "/dashboard/projects#proj-2", "/dashboard/portfolio"]));
  });

  it("accessible: the ring is one labelled image, the decorative bar is hidden, the goal bar is a labelled progress bar, icons are hidden", () => {
    const h = render(PARTIAL);
    expect(h).toMatch(/<div class="st-charts__ring" role="img" aria-label="Overall progress 63 percent"><svg viewBox="0 0 148 148" aria-hidden="true"/);
    expect(h).toContain('<div class="st-charts__bar" aria-hidden="true">');
    expect(h).toContain('role="progressbar" aria-valuenow="40" aria-valuemin="0" aria-valuemax="100" aria-label="Smart dustbin progress"');
    expect((h.match(/<svg /g) ?? []).length).toBe((h.match(/<svg [^>]*aria-hidden="true"/g) ?? []).length);
    expect(h).toContain('<ol class="st-charts__steps" aria-label="Steps of Smart dustbin">');
  });
});

describe("st-charts: the rules behind it", () => {
  it("the current project: in progress first, else the next to start, else the last one finished", () => {
    expect(currentProject(PARTIAL.projects)?.title).toBe("Smart dustbin");
    expect(currentProject(NEW.projects)?.title).toBe("Line-follower robot");
    expect(currentProject(DONE.projects)?.title).toBe("Smart dustbin"); // finished 1 Dec, after the line-follower (15 Oct)
    expect(currentProject([])).toBeNull();
  });
  it("milestones are the current project's own steps: done, the next one, and the rest", () => {
    expect(milestonesOf(PARTIAL.projects[0]).map((m) => m.state)).toEqual(["done", "done", "now", "todo", "todo"]);
    expect(milestonesOf(null)).toEqual([]);
  });
  it("last active: today, yesterday, N days ago; never in the future; nothing when there is no activity", () => {
    expect([agoText(0), agoText(1), agoText(6)]).toEqual(["today", "yesterday", "6 days ago"]);
    expect(daysFrom("2026-11-27", TODAY)).toBe(6);
    expect(progressModel(homeSummary(NEW), NEW.projects, undefined, TODAY).lastActive).toBeNull();
    const ev = { key: "x", kind: "step", at: "2026-12-04", day: "2026-12-04", title: "", detail: "", href: null, isDemo: false } as ActivityEvent;
    expect(progressModel(homeSummary(NEW), NEW.projects, ev, TODAY).lastActive?.daysAgo).toBe(0);
  });
  it("no projects at all: no milestones, and the next goal says where projects will show", () => {
    const h = render(records([]));
    expect(h).toContain("Projects for your class will show here.");
    expect(h).toContain("Find a project for your class");
    expect(h).not.toContain("st-charts__miles");
  });
});

describe("st-charts.css: scoped, the app's breakpoints, readable in both modes", () => {
  const css = readFileSync("src/app/dashboard/_student/st-charts/st-charts.css", "utf8").replace(/\/\*[\s\S]*?\*\//g, "");
  it("every rule is scoped to the section (.st-charts / .st-charts__*), so nothing outside it can change", () => {
    const selectors = [...css.matchAll(/([^{}@]+)\{[^{}]*\}/g)].map((m) => m[1].trim()).filter((s) => s && !/^(from|to|\d+%)$/.test(s));
    expect(selectors.length).toBeGreaterThan(40);
    for (const sel of selectors) for (const one of sel.split(",")) expect(one, one).toMatch(/\.st-charts/);
  });
  it("dark colours follow the device setting like the rest of the portal; motion respects prefers-reduced-motion; 44px targets on touch", () => {
    expect(css).toMatch(/@media \(prefers-color-scheme:dark\)\{\.rv \.st-charts\{--stc-blue:#5b9dff;/);
    expect(css).toMatch(/@media \(prefers-reduced-motion:reduce\)\{\.rv \.st-charts__ring \.st-charts__arc,\.rv \.st-charts__bar i\{animation:none\}\}/);
    expect(css).toMatch(/@media \(pointer:coarse\)\{\.rv \.st-charts \.btn,\.rv \.st-charts__link\{min-height:var\(--touch\)\}\}/);
  });
  it("the section's buttons: white text on blue to indigo, at least 4.5:1 at both ends (WCAG AA)", () => {
    const lum = (hex: string) => {
      const c = [1, 3, 5].map((i) => parseInt(hex.slice(i, i + 2), 16) / 255).map((v) => (v <= 0.03928 ? v / 12.92 : ((v + 0.055) / 1.055) ** 2.4));
      return 0.2126 * c[0] + 0.7152 * c[1] + 0.0722 * c[2];
    };
    const ratio = (a: string, b: string) => { const [x, y] = [lum(a), lum(b)].sort((p, q) => q - p); return (x + 0.05) / (y + 0.05); };
    const a = /--stc-cta-a:(#[0-9a-f]{6})/.exec(css)![1], b = /--stc-cta-b:(#[0-9a-f]{6})/.exec(css)![1];
    expect(ratio("#ffffff", a)).toBeGreaterThanOrEqual(4.5);
    expect(ratio("#ffffff", b)).toBeGreaterThanOrEqual(4.5);
    expect(css).toMatch(/\.rv \.st-charts \.btn\.st-charts__cta\{[^}]*color:#fff;/);
  });
});
