// The Student Dashboard's activity history, analytics and notices, worked out ONLY from the signed-in student's own records (what
// records.ts loaded for them). Pure functions: no database, no clock unless one is passed, no made-up numbers. A sample record counts
// like any other but keeps its isDemo flag, so the page can say a figure includes sample data.
import type { CertificateView, ClubView, CompetitionView, ContributionActivity, MentorView, ProjectView } from "./records";

export type ActivityKind = "step" | "project" | "idea" | "idea_published" | "club_joined" | "club_left" | "club_activity" | "competition" | "result" | "certificate" | "mentor";
export type ActivityEvent = { key: string; kind: ActivityKind; at: string; day: string; title: string; detail: string; href: string | null; isDemo: boolean };
export type StudentRecords = {
  projects: ProjectView[]; clubs: ClubView[]; competitions: CompetitionView[]; certificates: CertificateView[]; mentors: MentorView[];
  contributions: ContributionActivity[];
};

// ---- dates (YYYY-MM-DD in India; plain arithmetic on the calendar date, so no time zone can shift a day) --------------------------
const DAY = 86_400_000;
const isDate = (s: string) => /^\d{4}-\d{2}-\d{2}$/.test(s);
const utcOf = (d: string) => Date.UTC(Number(d.slice(0, 4)), Number(d.slice(5, 7)) - 1, Number(d.slice(8, 10)));
const dateOf = (ms: number) => new Date(ms).toISOString().slice(0, 10);
export const addDays = (d: string, n: number) => dateOf(utcOf(d) + n * DAY);
/** Monday = 0 ... Sunday = 6. */
export const weekdayOf = (d: string) => (new Date(utcOf(d)).getUTCDay() + 6) % 7;
export const mondayOf = (d: string) => addDays(d, -weekdayOf(d));
const indiaDay = new Intl.DateTimeFormat("en-CA", { timeZone: "Asia/Kolkata" });
/** The calendar day in India of a timestamp, or the date itself. */
export const dayOf = (at: string) => (isDate(at) ? at : indiaDay.format(new Date(at)));
/** A sortable instant for a timestamp or a date (a date counts from the start of that day in India). */
const instantOf = (at: string) => (isDate(at) ? new Date(`${at}T00:00:00+05:30`).getTime() : new Date(at).getTime());

// ---- the activity history -----------------------------------------------------------------------------------------------------------
/** Everything the student did, newest first. Only things that have happened (an upcoming club activity is a notice, not history). */
export function activityEvents(r: StudentRecords, today: string): ActivityEvent[] {
  const out: ActivityEvent[] = [];
  const add = (e: Omit<ActivityEvent, "day">) => { const day = dayOf(e.at); if (day <= today) out.push({ ...e, day }); };
  for (const p of r.projects) {
    for (const st of p.steps) {
      if (st.done && st.completedAt) add({ key: `step-${st.id}`, kind: "step", at: st.completedAt, title: `Completed step ${st.position}: ${st.title}`, detail: p.title, href: "/dashboard/projects", isDemo: p.isDemo });
    }
    if (p.status === "completed" && p.completedAt) add({ key: `project-${p.id}`, kind: "project", at: p.completedAt, title: `Finished the project ${p.title}`, detail: `All ${p.total} steps done`, href: "/dashboard/projects", isDemo: p.isDemo });
  }
  for (const c of r.contributions) {
    if (c.submittedAt) add({ key: `idea-${c.id}`, kind: "idea", at: c.submittedAt, title: `Sent the idea "${c.title}"`, detail: `RV-${c.id}`, href: "/my-contributions", isDemo: c.isDemo });
    if (c.publishedAt) add({ key: `idea-pub-${c.id}`, kind: "idea_published", at: c.publishedAt, title: `Your idea "${c.title}" was published`, detail: `RV-${c.id}`, href: "/my-contributions", isDemo: c.isDemo });
  }
  for (const k of r.clubs) {
    const noun = k.kind === "team" ? "team" : "club";
    add({ key: `club-${k.id}`, kind: "club_joined", at: k.joinedOn, title: `Joined the ${noun} ${k.name}`, detail: k.role === "captain" ? "Captain" : "Member", href: "/dashboard/clubs", isDemo: k.isDemo });
    if (k.leftOn) add({ key: `club-left-${k.id}`, kind: "club_left", at: k.leftOn, title: `Left the ${noun} ${k.name}`, detail: "", href: "/dashboard/clubs", isDemo: k.isDemo });
    for (const a of k.activities) {
      if (!a.upcoming) add({ key: `act-${a.id}`, kind: "club_activity", at: a.heldOn, title: `${k.name}: ${a.title}`, detail: a.detail, href: "/dashboard/clubs", isDemo: k.isDemo });
    }
  }
  for (const c of r.competitions) {
    if (c.registeredAt) add({ key: `comp-${c.id}`, kind: "competition", at: c.registeredAt, title: `Entered ${c.name}`, detail: c.teamName ? `Team ${c.teamName}` : "", href: "/dashboard/competitions", isDemo: c.isDemo });
    if (c.result && c.resultsPublishedAt) add({ key: `result-${c.id}`, kind: "result", at: c.resultsPublishedAt, title: `${c.result} in ${c.name}`, detail: c.achievement, href: "/dashboard/competitions", isDemo: c.isDemo });
  }
  for (const c of r.certificates) add({ key: `cert-${c.id}`, kind: "certificate", at: c.issuedOn, title: `Certificate: ${c.title}`, detail: `Issued by ${c.issuer}`, href: "/dashboard/portfolio", isDemo: c.isDemo });
  for (const m of r.mentors) if (m.assignedAt) add({ key: `mentor-${m.id}`, kind: "mentor", at: m.assignedAt, title: `${m.name} became your mentor`, detail: m.subjects.slice(0, 3).join(", "), href: "/dashboard/mentors", isDemo: m.isDemo });
  return out.sort((a, b) => instantOf(b.at) - instantOf(a.at) || a.key.localeCompare(b.key));
}

// ---- series for the charts ----------------------------------------------------------------------------------------------------------
export type DayCell = { day: string; count: number; future: boolean };
/** Whole weeks (Monday to Sunday) ending with the current one: one cell per day, counting the activities of that day. */
export function dailyGrid(days: string[], today: string, weeks = 12): DayCell[] {
  const counts = new Map<string, number>();
  for (const d of days) counts.set(d, (counts.get(d) ?? 0) + 1);
  const start = addDays(mondayOf(today), -7 * (weeks - 1));
  return Array.from({ length: weeks * 7 }, (_, i) => {
    const day = addDays(start, i);
    return { day, count: counts.get(day) ?? 0, future: day > today };
  });
}

export type WeekPoint = { weekStart: string; value: number };
/** How many of the given days fall in each of the last `weeks` weeks (Monday starts), oldest first. */
export function weeklyCounts(days: string[], today: string, weeks = 12): WeekPoint[] {
  const first = addDays(mondayOf(today), -7 * (weeks - 1));
  const out = Array.from({ length: weeks }, (_, i) => ({ weekStart: addDays(first, 7 * i), value: 0 }));
  for (const d of days) {
    if (d < first || d > today) continue;
    out[Math.floor((utcOf(d) - utcOf(first)) / (7 * DAY))].value++;
  }
  return out;
}

/** Days with at least one activity or sign-in in each week: how often the student came back (0 to 7). */
export function activeDaysPerWeek(days: string[], today: string, weeks = 12): WeekPoint[] {
  return weeklyCounts([...new Set(days)], today, weeks);
}

// ---- the summary cards --------------------------------------------------------------------------------------------------------------
export type HomeSummary = {
  progress: { percent: number; done: number; total: number; started: number };
  activeProjects: number; completedProjects: number; stepsCompleted: number;
  clubs: { current: number; total: number }; competitions: { entered: number; upcoming: number; podiums: number };
  certificates: number; includesSamples: boolean;
};

export function homeSummary(r: StudentRecords): HomeSummary {
  const started = r.projects.filter((p) => p.status !== "not_started");
  const done = started.reduce((n, p) => n + p.done, 0);
  const total = started.reduce((n, p) => n + p.total, 0);
  return {
    progress: { percent: total ? Math.round((done * 100) / total) : 0, done, total, started: started.length },
    activeProjects: r.projects.filter((p) => p.status === "in_progress").length,
    completedProjects: r.projects.filter((p) => p.status === "completed").length,
    stepsCompleted: r.projects.reduce((n, p) => n + p.done, 0),
    clubs: { current: r.clubs.filter((c) => c.current).length, total: r.clubs.length },
    competitions: {
      entered: r.competitions.length, upcoming: r.competitions.filter((c) => c.status === "upcoming").length,
      podiums: r.competitions.filter((c) => c.result === "Winner" || c.result === "Runner-up").length,
    },
    certificates: r.certificates.length,
    includesSamples: [r.projects, r.clubs, r.competitions, r.certificates, r.mentors, r.contributions].some((rows) => rows.some((x) => x.isDemo)),
  };
}

// ---- notices -------------------------------------------------------------------------------------------------------------------------
export type Notice = { key: string; at: string; title: string; detail: string; href: string | null; upcoming: boolean; isDemo: boolean };
const NEW_PROJECT_DAYS = 30;
const SOON_DAYS = 14;
const RECENT_DAYS = 90;

/**
 * The student's notices: what is coming up in the next two weeks (club activities, competitions), and what changed for them in the
 * last 90 days (a certificate issued, results published, a new project for their class, a mentor assigned, an idea published or not
 * accepted). Coming-up first (soonest first), then the rest newest first.
 */
export function studentNotices(r: StudentRecords, today: string, max = 40): Notice[] {
  const soon = addDays(today, SOON_DAYS);
  const recent = addDays(today, -RECENT_DAYS);
  const coming: Notice[] = [];
  const updates: Notice[] = [];
  const update = (n: Omit<Notice, "upcoming">) => { const d = dayOf(n.at); if (d >= recent && d <= today) updates.push({ ...n, upcoming: false }); };
  for (const k of r.clubs) {
    if (!k.current) continue;
    for (const a of k.activities) if (a.upcoming && a.heldOn <= soon) coming.push({ key: `act-${a.id}`, at: a.heldOn, title: `${k.name}: ${a.title}`, detail: a.detail, href: "/dashboard/clubs", upcoming: true, isDemo: k.isDemo });
  }
  for (const c of r.competitions) {
    if (c.status === "upcoming" && c.startsOn <= soon) coming.push({ key: `comp-${c.id}`, at: c.startsOn, title: `${c.name} starts`, detail: c.location, href: "/dashboard/competitions", upcoming: true, isDemo: c.isDemo });
    if (c.result && c.resultsPublishedAt) update({ key: `result-${c.id}`, at: c.resultsPublishedAt, title: `Results are out for ${c.name}`, detail: c.achievement ? `${c.result} · ${c.achievement}` : c.result, href: "/dashboard/competitions", isDemo: c.isDemo });
  }
  for (const c of r.certificates) update({ key: `cert-${c.id}`, at: c.issuedOn, title: `Your certificate is ready: ${c.title}`, detail: `Issued by ${c.issuer}. Download it from Portfolio & certificates.`, href: "/dashboard/portfolio", isDemo: c.isDemo });
  for (const p of r.projects) {
    if (p.forYourClass && p.status === "not_started" && p.addedAt && dayOf(p.addedAt) >= addDays(today, -NEW_PROJECT_DAYS)) {
      update({ key: `project-${p.id}`, at: p.addedAt, title: `New project for your class: ${p.title}`, detail: p.summary, href: "/dashboard/projects", isDemo: p.isDemo });
    }
  }
  for (const m of r.mentors) if (m.assignedAt) update({ key: `mentor-${m.id}`, at: m.assignedAt, title: `${m.name} is now your mentor`, detail: m.subjects.slice(0, 3).join(", "), href: "/dashboard/mentors", isDemo: m.isDemo });
  for (const c of r.contributions) {
    if (c.publishedAt) update({ key: `idea-${c.id}`, at: c.publishedAt, title: `Your idea is published: ${c.title}`, detail: `RV-${c.id}`, href: "/my-contributions", isDemo: c.isDemo });
    else if (c.status === "rejected" && c.updatedAt) update({ key: `idea-${c.id}`, at: c.updatedAt, title: `Your idea was not accepted: ${c.title}`, detail: "See the reason in My Contributions.", href: "/my-contributions", isDemo: c.isDemo });
  }
  coming.sort((a, b) => a.at.localeCompare(b.at) || a.key.localeCompare(b.key));
  updates.sort((a, b) => instantOf(b.at) - instantOf(a.at) || a.key.localeCompare(b.key));
  return [...coming, ...updates].slice(0, max);
}
