// The "Your progress" section (st-charts) of the Student Portal home: what it shows, worked out ONLY from the records the home page
// already loaded for the signed-in student (pages.tsx -> records.ts, every query scoped to the session's user id). Pure: no database,
// no clock (today is passed in), no made-up numbers. The overall percentage is the existing rule (homeSummary in analytics.ts); this
// file only decides the words, the links and which project the milestones and the next goal are about.
import type { ActivityEvent, HomeSummary } from "../../../../lib/student/analytics";
import type { ProjectView } from "../../../../lib/student/records";

export type Milestone = { position: number; title: string; state: "done" | "now" | "todo" };
export type Goal =
  | { kind: "finish" | "start"; project: ProjectView }
  | { kind: "all-done"; finished: number; projects: number }
  | { kind: "none" };
export type ProgressModel = {
  /** homeSummary().progress: steps done / steps in the projects the student has started (the existing rule), and its parts. */
  percent: number; done: number; total: number; started: number;
  steps: number; finished: number; projects: number; allDone: boolean; certificates: number;
  headline: string; message: string;
  cta: { label: string; href: string };
  /** The project the milestones and the next goal are about: the one in progress, else the next to start, else the last finished. */
  current: ProjectView | null;
  milestones: Milestone[];
  goal: Goal;
  motivate: { title: string; text: string };
  lastActive: { day: string; daysAgo: number } | null;
};

const PROJECTS = "/dashboard/projects";
/** The project's card on the Projects page (each card's heading has the id proj-<id>). */
export const projectHref = (p: ProjectView | null) => (p ? `${PROJECTS}#proj-${p.id}` : PROJECTS);
const plural = (n: number, one: string, many: string) => `${n} ${n === 1 ? one : many}`;
const utc = (d: string) => Date.UTC(Number(d.slice(0, 4)), Number(d.slice(5, 7)) - 1, Number(d.slice(8, 10)));
/** Whole days from one calendar day (YYYY-MM-DD) to another. */
export const daysFrom = (day: string, today: string) => Math.round((utc(today) - utc(day)) / 86_400_000);
/** "today", "yesterday", "6 days ago". */
export const agoText = (days: number) => (days <= 0 ? "today" : days === 1 ? "yesterday" : `${days} days ago`);

/** The project the section is about. records.ts lists the projects in progress first, then the ones to start, completed last. */
export function currentProject(projects: ProjectView[]): ProjectView | null {
  const finished = projects.filter((p) => p.status === "completed");
  const newest = [...finished].sort((a, b) => String(b.completedAt ?? "").localeCompare(String(a.completedAt ?? "")))[0];
  return projects.find((p) => p.status === "in_progress") ?? projects.find((p) => p.status === "not_started") ?? newest ?? null;
}

/** The current project's own steps as milestones: done, the next one to do ("now"), and the rest. */
export function milestonesOf(p: ProjectView | null): Milestone[] {
  if (!p) return [];
  const next = p.steps.findIndex((s) => !s.done);
  return p.steps.map((s, i) => ({ position: s.position, title: s.title, state: s.done ? "done" : i === next ? "now" : "todo" }));
}

/**
 * Everything the section shows. `lastActivity` is the newest thing the student did (the first event of the home's timeline, which
 * activityEvents() sorts newest first); sign-ins are not counted, since the student is signed in while reading this.
 */
export function progressModel(s: HomeSummary, projects: ProjectView[], lastActivity: ActivityEvent | null | undefined, today: string): ProgressModel {
  const { percent, done, total, started } = s.progress;
  const finished = projects.filter((p) => p.status === "completed").length;
  const allDone = projects.length > 0 && finished === projects.length;
  const current = currentProject(projects);
  const left = current ? current.total - current.done : 0;

  let headline: string, message: string, cta: ProgressModel["cta"], motivate: ProgressModel["motivate"];
  if (!started) {
    headline = "Let's get started";
    message = projects.length
      ? `${plural(projects.length, "project is", "projects are")} waiting for you. Tick your first step and your progress shows here.`
      : "Projects for your class will show here.";
    cta = { label: "Start Learning", href: projectHref(current) };
    motivate = { title: "Start your first project today", text: "Every step you tick on Projects counts towards your progress." };
  } else if (allDone) {
    headline = "Amazing work!";
    message = `You've completed every one of your projects: ${plural(done, "step", "steps")} in all.`;
    cta = { label: "See Your Projects", href: projectHref(current) };
    motivate = { title: "Amazing work, you've completed everything!", text: "New projects, clubs and competitions will show up here." };
  } else if (percent === 100 && current) { // every project started is finished; others are still to start
    headline = "Nice work!";
    message = "Every project you started is finished.";
    cta = { label: "Continue Learning", href: projectHref(current) };
    motivate = { title: "Pick your next project", text: `${current.title} is ready when you are.` };
  } else {
    headline = percent >= 50 ? "Great progress!" : "Good start!";
    message = `You've completed ${percent}% of the steps in the projects you started.`;
    cta = { label: "Continue Learning", href: projectHref(current) };
    motivate = current
      ? { title: "You're on the right track!", text: `${plural(left, "step", "steps")} left to finish ${current.title}.` }
      : { title: "You're on the right track!", text: "Keep going: every step you tick counts." };
  }

  const goal: Goal = allDone ? { kind: "all-done", finished, projects: projects.length }
    : !current ? { kind: "none" }
    : { kind: current.status === "in_progress" ? "finish" : "start", project: current };

  const lastDay = lastActivity?.day ?? null;
  return {
    percent, done, total, started, steps: s.stepsCompleted, finished, projects: projects.length, allDone, certificates: s.certificates,
    headline, message, cta, current, milestones: milestonesOf(current), goal, motivate,
    lastActive: lastDay ? { day: lastDay, daysAgo: Math.max(0, daysFrom(lastDay, today)) } : null,
  };
}
