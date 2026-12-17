// What the dashboard's routes render for a STUDENT (role ST, read from the database by getDashboardContext). Each function loads that
// student's own records, then returns a plain view. The route pages call these only after their own sign-in and role checks; every
// other role keeps its existing pages unchanged. The data is read on every request (and LiveRefresh reads it again while the page is
// open), so new records from other modules show without a redeploy.
import { pool } from "../../../lib/db";
import { deriveTasks, type Account } from "../../../lib/dashboardData";
import type { RoleDashboard, Section } from "../../../lib/dashboardConfig";
import * as R from "../../../lib/student/records";
import * as A from "../../../lib/student/analytics";
import { sampleDataVisible } from "../../../lib/student/sample";
import { StudentClubsView, StudentCompetitionsView, StudentHomeView, StudentMentorsView, StudentNotificationsView, StudentPortfolioView, StudentProjectsView } from "./views";
import "./student.css";

const db = () => pool as never;
const refOf = (a: Account) => R.studentRefOf(Number(a.id), a.profile);
const options = (): R.ReadOptions => ({ showSamples: sampleDataVisible() });
const consentPending = (a: Account) => a.ageCategory === "minor" && Boolean(a.guardian) && a.guardian?.consentStatus !== "granted";
/**
 * A minor's consent, as the home page shows it (the same rules as before: only a grant recorded in the database counts, so a minor
 * with no guardian record shows "Pending"; who the guardian is shows only when there is a record).
 */
const consentOf = (a: Account) => (a.ageCategory === "minor"
  ? { granted: a.guardian?.consentStatus === "granted", guardian: a.guardian ? `${a.guardian.relationship}: ${a.guardian.guardianName}` : null } : null);

/** Every record the home page and the notifications summarise, for this one student. */
async function allRecords(a: Account, today: string): Promise<A.StudentRecords & { signIns: string[] }> {
  const s = refOf(a), o = options();
  const certificates = await R.loadCertificates(db(), s, o);
  const [projects, clubs, competitions, mentors, contributions, signIns] = await Promise.all([
    R.loadProjects(db(), s, o), R.loadClubs(db(), s, o, certificates, today), R.loadCompetitions(db(), s, o, certificates, today),
    R.loadMentors(db(), s, o), R.loadContributionActivity(db(), s, o), R.loadSignIns(db(), s),
  ]);
  return { projects, clubs, competitions, certificates, mentors, contributions, signIns };
}

export async function studentHomePage(a: Account, dash: RoleDashboard) {
  const today = R.todayInIndia();
  const r = await allRecords(a, today);
  const events = A.activityEvents(r, today);
  const stepDays = r.projects.flatMap((p) => p.steps.filter((x) => x.done && x.completedAt).map((x) => A.dayOf(x.completedAt as string)));
  return (
    <StudentHomeView
      role={dash.label} firstName={a.fullName.split(" ")[0]} tagline={dash.tagline} consent={consentOf(a)} tasks={deriveTasks(a)}
      summary={A.homeSummary(r)} projects={r.projects} timeline={events.slice(0, 8)} today={today}
      heat={A.dailyGrid(events.map((e) => e.day), today)} steps={A.weeklyCounts(stepDays, today)}
      activeDays={A.activeDaysPerWeek([...events.map((e) => e.day), ...r.signIns.map(A.dayOf)], today)}
      achievement={events.find((e) => e.kind === "certificate" || e.kind === "result" || e.kind === "project") ?? null}
    />
  );
}

export async function studentNotificationsPage(a: Account) {
  const today = R.todayInIndia();
  return <StudentNotificationsView tasks={deriveTasks(a)} notices={A.studentNotices(await allRecords(a, today), today)} />;
}

/** One of the student's own sections (Projects, Mentors, Clubs & teams, Competitions, Portfolio & certificates). */
export async function studentSectionPage(section: Section, a: Account, dash: RoleDashboard) {
  const s = refOf(a), o = options(), head = { role: dash.label, title: section.label, description: section.description };
  switch (section.slug) {
    case "projects":
      return <StudentProjectsView {...head} className={s.className} udise={s.udise} projects={await R.loadProjects(db(), s, o)} />;
    case "mentors":
      return <StudentMentorsView {...head} mentors={await R.loadMentors(db(), s, o)} consentPending={consentPending(a)} />;
    case "clubs":
      return <StudentClubsView {...head} clubs={await R.loadClubs(db(), s, o, await R.loadCertificates(db(), s, o))} />;
    case "competitions":
      return <StudentCompetitionsView {...head} competitions={await R.loadCompetitions(db(), s, o, await R.loadCertificates(db(), s, o))} />;
    case "portfolio": {
      const [certificates, projects, items] = await Promise.all([R.loadCertificates(db(), s, o), R.loadProjects(db(), s, o), R.loadPortfolioItems(db(), s, o)]);
      const completed = projects.filter((p) => p.status === "completed").sort((x, y) => String(y.completedAt).localeCompare(String(x.completedAt)));
      return <StudentPortfolioView {...head} certificates={certificates} completedProjects={completed} workSamples={items.workSamples} documents={items.documents} />;
    }
    default:
      return null;
  }
}
