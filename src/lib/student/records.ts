// The Student Dashboard's records: what each page reads, and the one thing a student writes (ticking their own project steps).
// EVERY query is scoped to one student: `s.id` is the id the caller took from the verified session (getDashboardContext or
// studentApi), never from the request. Nothing here selects another student's rows, a password, a one-time code or a contact detail.
// Reads only from the existing modules' tables (users, login_events, cw_contributions and their attachments): they are never changed.
// Before migration 034 is applied its tables do not exist: those reads give an empty list (the page shows its friendly empty state)
// and the server log says once which migration is missing. Any other database error is thrown to the page's error state.
import { projectsReturnPath, siteUrl } from "../session";
import { realOrSample } from "./sample";

export type Db = { query: (sql: string, params?: unknown[]) => Promise<{ rows: any[] }> };
/** The signed-in student: the id from the session, the class and the school's UDISE code from their own profile. */
export type StudentRef = { id: number; className: string | null; udise: string | null };
export type ReadOptions = { showSamples: boolean; site?: string; projectsPath?: string };

const MISSING = new Set(["42P01", "42703"]);
const warned = new Set<string>();
async function rowsOf(db: Db, area: string, sql: string, params: unknown[]): Promise<any[]> {
  try {
    return (await db.query(sql, params)).rows;
  } catch (e) {
    if (!MISSING.has((e as { code?: string })?.code ?? "")) throw e;
    if (!warned.has(area)) { // no SQL, ids or row data in the log: only what is missing
      warned.add(area);
      console.error(`student dashboard: the ${area} records are not set up in this database yet (migration 034, see docs/migrations.md)`);
    }
    return [];
  }
}

const iso = (v: unknown): string | null => (v ? new Date(v as string).toISOString() : null);
const text = (v: unknown): string => (typeof v === "string" ? v : v == null ? "" : String(v));
const list = (v: unknown): string[] => (Array.isArray(v) ? v.filter((x): x is string => typeof x === "string" && x.trim() !== "") : []);
const norm = (s: string) => s.trim().toLocaleLowerCase("en-IN");
/** Today as YYYY-MM-DD in India (the dates students see). */
export const todayInIndia = (now = new Date()): string => new Intl.DateTimeFormat("en-CA", { timeZone: "Asia/Kolkata" }).format(now);

/** The student's class and UDISE code from their profile, checked: anything unexpected counts as not given. */
export function studentRefOf(id: number, profile: Record<string, unknown> | null | undefined): StudentRef {
  const p = profile ?? {};
  const className = typeof p.class === "string" && p.class.trim() ? p.class.trim().slice(0, 40) : null;
  const udise = typeof p.udise === "string" && /^[0-9]{11}$/.test(p.udise.trim()) ? p.udise.trim() : null;
  return { id, className, udise };
}

// ---- projects ---------------------------------------------------------------------------------------------------------------------
export type StepView = { id: number; position: number; title: string; detail: string; done: boolean; completedAt: string | null };
export type KitCheck = { state: "none" | "ready" | "missing" | "unknown"; missing: string[]; reason?: "no-udise" | "no-kits" };
export type ProjectStatus = "not_started" | "in_progress" | "completed";
export type ProjectView = {
  id: number; title: string; summary: string; kits: string[]; kitCheck: KitCheck; steps: StepView[]; done: number; total: number;
  percent: number; status: ProjectStatus; startedAt: string | null; completedAt: string | null; addedAt: string | null;
  forYourClass: boolean; catalogueUrl: string | null; isDemo: boolean;
};

function kitCheckOf(needed: string[], school: Array<{ name: string; quantity: number }>, udise: string | null): KitCheck {
  if (!needed.length) return { state: "none", missing: [] };
  if (!udise) return { state: "unknown", missing: [], reason: "no-udise" };
  if (!school.length) return { state: "unknown", missing: [], reason: "no-kits" };
  const have = new Set(school.filter((k) => k.quantity > 0).map((k) => norm(k.name)));
  const missing = needed.filter((k) => !have.has(norm(k)));
  return missing.length ? { state: "missing", missing } : { state: "ready", missing: [] };
}

// in progress first, then the ones the school's kits cover, then the rest, completed last
const rankOf = (p: ProjectView) => (p.status === "in_progress" ? 0 : p.status === "completed" ? 3 : p.kitCheck.state === "ready" || p.kitCheck.state === "none" ? 1 : 2);

/**
 * The projects for the student's class (active ones whose classes include it), plus any project they already have progress on,
 * each with its steps, the student's own ticks, progress %, status, and whether their school's kits cover what it needs.
 */
export async function loadProjects(db: Db, s: StudentRef, o: ReadOptions): Promise<ProjectView[]> {
  const rows = await rowsOf(db, "projects", `
    SELECT p.id, p.title, p.summary, p.kits, p.catalogue_post_id, p.is_demo, p.created_at,
           (p.is_active AND $2::text = ANY (p.class_levels)) AS for_class
      FROM projects p
     WHERE (p.is_active AND $2::text = ANY (p.class_levels))
        OR EXISTS (SELECT 1 FROM student_project_progress sp JOIN project_steps st ON st.id = sp.step_id
                    WHERE st.project_id = p.id AND sp.user_id = $1)
     ORDER BY p.title, p.id`, [s.id, s.className]);
  const visible = realOrSample(rows.map((r) => ({ r, isDemo: r.is_demo === true })), o.showSamples).map((x) => x.r);
  if (!visible.length) return [];

  const ids = visible.map((r) => Number(r.id));
  const steps = await rowsOf(db, "projects", `
    SELECT st.id, st.project_id, st.position, st.title, st.detail, sp.completed_at
      FROM project_steps st
      LEFT JOIN student_project_progress sp ON sp.step_id = st.id AND sp.user_id = $1
     WHERE st.project_id = ANY ($2::int[])
     ORDER BY st.project_id, st.position`, [s.id, ids]);
  const kitRows = s.udise ? await rowsOf(db, "projects", "SELECT kit_name, quantity, is_demo FROM school_kits WHERE school_udise = $1", [s.udise]) : [];
  const school = realOrSample(kitRows.map((k) => ({ name: text(k.kit_name), quantity: Number(k.quantity), isDemo: k.is_demo === true })), o.showSamples);

  const site = (o.site ?? siteUrl()).replace(/\/+$/, "");
  const path = o.projectsPath ?? projectsReturnPath();
  const out = visible.map((r): ProjectView => {
    const own: StepView[] = steps.filter((x) => Number(x.project_id) === Number(r.id)).map((x) => ({
      id: Number(x.id), position: Number(x.position), title: text(x.title), detail: text(x.detail), done: x.completed_at != null, completedAt: iso(x.completed_at),
    }));
    const done = own.filter((x) => x.done).length;
    const total = own.length;
    const times = own.map((x) => x.completedAt).filter((x): x is string => Boolean(x)).sort();
    const status: ProjectStatus = total > 0 && done === total ? "completed" : done > 0 ? "in_progress" : "not_started";
    const kits = list(r.kits);
    return {
      id: Number(r.id), title: text(r.title), summary: text(r.summary), kits, kitCheck: kitCheckOf(kits, school, s.udise), steps: own,
      done, total, percent: total ? Math.round((done * 100) / total) : 0, status,
      startedAt: times[0] ?? null, completedAt: status === "completed" ? times[times.length - 1] ?? null : null, addedAt: iso(r.created_at),
      forYourClass: r.for_class === true,
      catalogueUrl: r.catalogue_post_id ? `${site}${path}?project=${Number(r.catalogue_post_id)}` : null, isDemo: r.is_demo === true,
    };
  });
  return out.sort((a, b) => rankOf(a) - rankOf(b) || a.title.localeCompare(b.title));
}

export type StepResult = { ok: true; projectId: number; done: number; total: number; percent: number; status: ProjectStatus } | { ok: false; reason: "not_found" };

/**
 * The student ticks (or unticks) one step of a project they can see on their Projects page. Anything else (another class's project,
 * a hidden sample project, a step that does not exist) is "not_found", so nothing tells one case from another. Only the student's own
 * progress row is written.
 */
export async function setStepDone(db: Db, s: StudentRef, stepId: number, done: boolean, o: ReadOptions): Promise<StepResult> {
  const project = (await loadProjects(db, s, o)).find((p) => p.steps.some((x) => x.id === stepId));
  if (!project) return { ok: false, reason: "not_found" };
  if (done) await db.query("INSERT INTO student_project_progress (user_id, step_id) VALUES ($1, $2) ON CONFLICT DO NOTHING", [s.id, stepId]);
  else await db.query("DELETE FROM student_project_progress WHERE user_id = $1 AND step_id = $2", [s.id, stepId]);
  const n = (await db.query(`
    SELECT count(*)::int AS total, count(sp.step_id)::int AS done
      FROM project_steps st LEFT JOIN student_project_progress sp ON sp.step_id = st.id AND sp.user_id = $1
     WHERE st.project_id = $2`, [s.id, project.id])).rows[0] ?? { total: 0, done: 0 };
  const total = Number(n.total), d = Number(n.done);
  return { ok: true, projectId: project.id, done: d, total, percent: total ? Math.round((d * 100) / total) : 0, status: total > 0 && d === total ? "completed" : d > 0 ? "in_progress" : "not_started" };
}

// ---- mentors ----------------------------------------------------------------------------------------------------------------------
export type MentorView = { id: number; name: string; subjects: string[]; experience: string; hours: string; languages: string[]; assignedAt: string | null; note: string; isDemo: boolean };

/** The mentors assigned to the student: only accounts whose role is mentor. Name and what they offer; never an email or phone. */
export async function loadMentors(db: Db, s: StudentRef, o: ReadOptions): Promise<MentorView[]> {
  const rows = await rowsOf(db, "mentors", `
    SELECT sm.mentor_id, sm.assigned_at, sm.note, sm.is_demo, m.full_name, m.profile
      FROM student_mentors sm JOIN users m ON m.id = sm.mentor_id AND m.role = 'ME'
     WHERE sm.student_id = $1
     ORDER BY sm.assigned_at DESC, sm.mentor_id`, [s.id]);
  return realOrSample(rows.map((r): MentorView => {
    const p = r.profile && typeof r.profile === "object" ? r.profile : {};
    return {
      id: Number(r.mentor_id), name: text(r.full_name), subjects: list(p.subjects), experience: text(p.experience), hours: text(p.hoursPerMonth),
      languages: list(p.languages), assignedAt: iso(r.assigned_at), note: text(r.note), isDemo: r.is_demo === true,
    };
  }), o.showSamples);
}

// ---- certificates -----------------------------------------------------------------------------------------------------------------
export type CertificateView = {
  id: number; title: string; issuer: string; issuedOn: string; clubId: number | null; competitionId: number | null; projectId: number | null;
  fileType: string; downloadUrl: string; isDemo: boolean;
};
const FILE_TYPE: Record<string, string> = { "application/pdf": "PDF", "image/png": "PNG", "image/jpeg": "JPEG" };

/** The student's certificates (never the file itself: downloads go through /api/student/certificates/<id>, which checks the owner). */
export async function loadCertificates(db: Db, s: StudentRef, o: ReadOptions): Promise<CertificateView[]> {
  const rows = await rowsOf(db, "certificates", `
    SELECT id, title, issuer, issued_on::text AS issued_on, club_id, competition_id, project_id, mime, is_demo
      FROM certificates WHERE user_id = $1
     ORDER BY issued_on DESC, id DESC`, [s.id]);
  return realOrSample(rows.map((r): CertificateView => ({
    id: Number(r.id), title: text(r.title), issuer: text(r.issuer), issuedOn: text(r.issued_on),
    clubId: r.club_id == null ? null : Number(r.club_id), competitionId: r.competition_id == null ? null : Number(r.competition_id),
    projectId: r.project_id == null ? null : Number(r.project_id),
    fileType: r.is_demo === true ? "PDF" : FILE_TYPE[text(r.mime)] ?? "File", downloadUrl: `/api/student/certificates/${Number(r.id)}`, isDemo: r.is_demo === true,
  })), o.showSamples);
}

// ---- clubs & teams ----------------------------------------------------------------------------------------------------------------
export type ClubActivityView = { id: number; title: string; heldOn: string; detail: string; upcoming: boolean };
export type ClubView = {
  id: number; name: string; kind: "club" | "team"; description: string; role: "member" | "captain"; joinedOn: string; leftOn: string | null;
  current: boolean; achievement: string; activities: ClubActivityView[]; certificates: CertificateView[]; isDemo: boolean;
};

/**
 * The clubs and teams the student is or was in (the history), with the club's activities while they were a member. A membership is
 * current until its "left on" date has passed (a teacher can record the last day in advance, e.g. the end of term).
 */
export async function loadClubs(db: Db, s: StudentRef, o: ReadOptions, certificates: CertificateView[] = [], today = todayInIndia()): Promise<ClubView[]> {
  const rows = await rowsOf(db, "clubs", `
    SELECT c.id, c.name, c.kind, c.description, c.is_demo, cm.role, cm.joined_on::text AS joined_on, cm.left_on::text AS left_on, cm.achievement
      FROM club_members cm JOIN clubs c ON c.id = cm.club_id
     WHERE cm.user_id = $1
     ORDER BY (cm.left_on IS NOT NULL), cm.joined_on DESC, c.id`, [s.id]);
  const clubs = realOrSample(rows.map((r) => ({ r, isDemo: r.is_demo === true })), o.showSamples).map((x) => x.r);
  if (!clubs.length) return [];
  const acts = await rowsOf(db, "clubs", `
    SELECT a.id, a.club_id, a.title, a.held_on::text AS held_on, a.detail
      FROM club_activities a JOIN club_members cm ON cm.club_id = a.club_id AND cm.user_id = $1
     WHERE a.held_on >= cm.joined_on AND (cm.left_on IS NULL OR a.held_on <= cm.left_on)
     ORDER BY a.held_on DESC, a.id DESC
     LIMIT 300`, [s.id]);
  return clubs.map((r): ClubView => ({
    id: Number(r.id), name: text(r.name), kind: r.kind === "team" ? "team" : "club", description: text(r.description),
    role: r.role === "captain" ? "captain" : "member", joinedOn: text(r.joined_on), leftOn: r.left_on ? text(r.left_on) : null,
    current: !r.left_on || text(r.left_on) >= today,
    achievement: text(r.achievement),
    activities: acts.filter((a) => Number(a.club_id) === Number(r.id)).map((a) => ({
      id: Number(a.id), title: text(a.title), heldOn: text(a.held_on), detail: text(a.detail), upcoming: text(a.held_on) > today,
    })),
    certificates: certificates.filter((c) => c.clubId === Number(r.id)), isDemo: r.is_demo === true,
  })).sort((a, b) => Number(b.current) - Number(a.current)); // current ones first; otherwise the order above (stable sort)
}

// ---- competitions -----------------------------------------------------------------------------------------------------------------
export type CompetitionView = {
  id: number; name: string; startsOn: string; endsOn: string | null; location: string; status: "upcoming" | "ongoing" | "completed";
  teamName: string; registeredAt: string | null; resultsPublished: boolean; resultsPublishedAt: string | null; result: string | null;
  achievement: string; certificates: CertificateView[]; isDemo: boolean;
};
export const RESULT_LABEL: Record<string, string> = { winner: "Winner", runner_up: "Runner-up", finalist: "Finalist", merit: "Merit award", participated: "Participated" };

/**
 * The competitions the student entered. A result and an achievement are only read once the results are published: the publish time
 * is set AND has passed (a time in the future is a scheduled release, so nothing shows before it, not even that time).
 */
export async function loadCompetitions(db: Db, s: StudentRef, o: ReadOptions, certificates: CertificateView[] = [], today = todayInIndia()): Promise<CompetitionView[]> {
  const rows = await rowsOf(db, "competitions", `
    SELECT k.id, k.name, k.starts_on::text AS starts_on, k.ends_on::text AS ends_on, k.location, k.is_demo,
           CASE WHEN k.results_published_at <= now() THEN k.results_published_at END AS results_published_at, e.team_name, e.registered_at,
           CASE WHEN k.results_published_at <= now() THEN e.result END AS result,
           CASE WHEN k.results_published_at <= now() THEN e.achievement ELSE '' END AS achievement
      FROM competition_entries e JOIN competitions k ON k.id = e.competition_id
     WHERE e.user_id = $1
     ORDER BY k.starts_on DESC, k.id DESC`, [s.id]);
  return realOrSample(rows.map((r): CompetitionView => {
    const starts = text(r.starts_on), ends = r.ends_on ? text(r.ends_on) : null;
    const status = starts > today ? "upcoming" : (ends ?? starts) >= today ? "ongoing" : "completed";
    return {
      id: Number(r.id), name: text(r.name), startsOn: starts, endsOn: ends, location: text(r.location), status, teamName: text(r.team_name),
      registeredAt: iso(r.registered_at), resultsPublished: r.results_published_at != null, resultsPublishedAt: iso(r.results_published_at),
      result: r.result ? RESULT_LABEL[text(r.result)] ?? null : null,
      achievement: text(r.achievement), certificates: certificates.filter((c) => c.competitionId === Number(r.id)), isDemo: r.is_demo === true,
    };
  }), o.showSamples);
}

// ---- portfolio --------------------------------------------------------------------------------------------------------------------
export type WorkSample = { key: string; title: string; detail: string; at: string | null; href: string | null; external: boolean; downloadUrl: string | null; fileType: string | null; isDemo: boolean };
export type DocumentItem = { key: string; title: string; fileName: string; fileType: string; size: number | null; at: string | null; downloadUrl: string; isDemo: boolean };
const DOC_TYPE: Record<string, string> = {
  ...FILE_TYPE,
  "application/vnd.openxmlformats-officedocument.wordprocessingml.document": "Word",
  "application/vnd.openxmlformats-officedocument.presentationml.presentation": "PowerPoint",
};
const contributionCode = (id: number) => `RV-${id}`;

/**
 * Work samples and documents: the student's portfolio items, plus their own published ideas (cw_contributions) and the files attached
 * to them, read from the contribution workflow's tables (never changed here).
 */
export async function loadPortfolioItems(db: Db, s: StudentRef, o: ReadOptions): Promise<{ workSamples: WorkSample[]; documents: DocumentItem[] }> {
  const items = await rowsOf(db, "portfolio", `
    SELECT id, kind, title, description, link_url, file_name, mime, byte_size, (data IS NOT NULL) AS has_file, is_demo, created_at
      FROM portfolio_items WHERE user_id = $1
     ORDER BY created_at DESC, id DESC`, [s.id]);
  const ideas = await rowsOf(db, "contribution", `
    SELECT c.id, c.original->>'title' AS title, c.published_at, c.is_demo, a.file_name, a.mime, a.byte_size
      FROM cw_contributions c LEFT JOIN cw_contribution_attachments a ON a.contribution_id = c.id
     WHERE c.user_id = $1 AND c.status = 'published'
     ORDER BY c.published_at DESC NULLS LAST, c.id DESC`, [s.id]);

  const samples: WorkSample[] = [];
  const documents: DocumentItem[] = [];
  for (const r of items) {
    const id = Number(r.id), isDemo = r.is_demo === true;
    const download = r.has_file === true || isDemo ? `/api/student/portfolio/${id}` : null; // a sample item downloads a generated, labelled PDF
    const fileType = r.has_file === true ? DOC_TYPE[text(r.mime)] ?? "File" : isDemo && !r.link_url ? "PDF" : null;
    if (r.kind === "document") {
      if (download) documents.push({ key: `p${id}`, title: text(r.title), fileName: r.file_name ? text(r.file_name) : `${text(r.title)}.pdf`, fileType: fileType ?? "PDF", size: r.byte_size == null ? null : Number(r.byte_size), at: iso(r.created_at), downloadUrl: download, isDemo });
    } else {
      samples.push({ key: `p${id}`, title: text(r.title), detail: text(r.description), at: iso(r.created_at), href: r.link_url ? text(r.link_url) : null, external: Boolean(r.link_url), downloadUrl: r.link_url ? null : download, fileType: r.link_url ? null : fileType, isDemo });
    }
  }
  for (const r of ideas) {
    const id = Number(r.id), isDemo = r.is_demo === true;
    samples.push({ key: `c${id}`, title: text(r.title) || contributionCode(id), detail: `Published idea ${contributionCode(id)}`, at: iso(r.published_at), href: "/my-contributions", external: false, downloadUrl: null, fileType: null, isDemo });
    if (r.file_name) documents.push({ key: `c${id}`, title: `${text(r.title) || contributionCode(id)} (attachment)`, fileName: text(r.file_name), fileType: FILE_TYPE[text(r.mime)] ?? "File", size: r.byte_size == null ? null : Number(r.byte_size), at: iso(r.published_at), downloadUrl: `/api/student/attachments/${id}`, isDemo });
  }
  const byDate = (a: { at: string | null }, b: { at: string | null }) => String(b.at ?? "").localeCompare(String(a.at ?? ""));
  return { workSamples: realOrSample(samples, o.showSamples).sort(byDate), documents: realOrSample(documents, o.showSamples).sort(byDate) };
}

// ---- the student's own activity in the existing modules (read-only) ---------------------------------------------------------------
export type ContributionActivity = { id: number; title: string; status: string; submittedAt: string | null; publishedAt: string | null; updatedAt: string | null; isDemo: boolean };

/** Their ideas in the contribution workflow (submitted, published, not accepted), newest first. */
export async function loadContributionActivity(db: Db, s: StudentRef, o: ReadOptions): Promise<ContributionActivity[]> {
  const rows = await rowsOf(db, "contribution", `
    SELECT id, original->>'title' AS title, status, submitted_at, published_at, updated_at, is_demo
      FROM cw_contributions WHERE user_id = $1
     ORDER BY submitted_at DESC, id DESC
     LIMIT 200`, [s.id]);
  return realOrSample(rows.map((r): ContributionActivity => ({ // real ideas replace sample ones, as on every other page
    id: Number(r.id), title: text(r.title) || contributionCode(Number(r.id)), status: text(r.status), submittedAt: iso(r.submitted_at),
    publishedAt: r.status === "published" ? iso(r.published_at) : null, updatedAt: iso(r.updated_at), isDemo: r.is_demo === true,
  })), o.showSamples);
}

/** The student's own successful sign-ins of the last 120 days (only their times, for the "days active" chart). */
export async function loadSignIns(db: Db, s: StudentRef): Promise<string[]> {
  const rows = await rowsOf(db, "sign-in", `
    SELECT created_at FROM login_events
     WHERE user_id = $1 AND event_type = 'login_success' AND created_at >= now() - interval '120 days'
     ORDER BY created_at DESC
     LIMIT 2000`, [s.id]);
  return rows.map((r) => iso(r.created_at)).filter((x): x is string => Boolean(x));
}
