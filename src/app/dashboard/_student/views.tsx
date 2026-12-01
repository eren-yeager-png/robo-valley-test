// The Student Dashboard's pages as plain views: everything they show arrives in their props, already loaded for the signed-in
// student only (pages.tsx). No developer wording on any of them: an empty section says what will appear and who adds it.
import Link from "next/link";
import type { Task } from "../../../lib/dashboardData";
import type { ActivityEvent, DayCell, HomeSummary, Notice, WeekPoint } from "../../../lib/student/analytics";
import type { CertificateView, ClubView, CompetitionView, DocumentItem, MentorView, ProjectView, WorkSample } from "../../../lib/student/records";
import { ActivityHeatmap, WeekBars } from "./charts";
import { DownloadLink, Empty, PageHead, Progress, SampleBadge, StatusPill, fmtDate, fmtSize, plural } from "./parts";
import StepToggle from "./StepToggle";
import LiveRefresh from "./LiveRefresh";

const CONSENT = "Parent or guardian consent is pending.";

function Tasks({ tasks }: { tasks: Task[] }) {
  return (
    <ul className="tasks">
      {tasks.map((t) => (
        <li key={t.id} className={t.tone}>
          <div><b>{t.title}</b><span>{t.detail}</span></div>
          {t.href && <a className="btn" href={t.href}>Open</a>}
        </li>
      ))}
    </ul>
  );
}

function Timeline({ items }: { items: Array<{ key: string; at: string; title: string; detail: string; href: string | null; isDemo: boolean; upcoming?: boolean }> }) {
  return (
    <ol className="st-timeline">
      {items.map((e) => (
        <li key={e.key} className={e.upcoming ? "soon" : undefined}>
          <span className="when">{fmtDate(e.at)}</span>
          <b>{e.href ? <Link href={e.href}>{e.title}</Link> : e.title} <SampleBadge show={e.isDemo} /></b>
          {e.detail && <span className="what">{e.detail}</span>}
        </li>
      ))}
    </ol>
  );
}

function CertificateRow({ c }: { c: CertificateView }) {
  return (
    <li className="st-card" style={{ gap: 6 }}>
      <div className="st-top"><h3>{c.title} <SampleBadge show={c.isDemo} /></h3><DownloadLink href={c.downloadUrl} label="Download" type={c.fileType} /></div>
      <p className="st-meta"><span>Issued by <b>{c.issuer}</b></span><span>{fmtDate(c.issuedOn)}</span><span>{c.fileType}</span></p>
    </li>
  );
}

// ---- Home ------------------------------------------------------------------------------------------------------------------------
export type HomeProps = {
  role: string; firstName: string; tagline: string; tasks: Task[]; summary: HomeSummary;
  /**
   * A minor's parent or guardian consent (null for adults): granted or not, and who ("Mother: Lakshmi"; never a contact detail; null
   * when the minor has no guardian record, which shows as Pending without a name).
   */
  consent: { granted: boolean; guardian: string | null } | null;
  projects: ProjectView[]; timeline: ActivityEvent[]; heat: DayCell[]; steps: WeekPoint[]; activeDays: WeekPoint[]; today: string;
};

export function StudentHomeView(p: HomeProps) {
  const s = p.summary;
  const learning = p.projects.filter((x) => x.status !== "not_started").slice(0, 5);
  return (
    <>
      <LiveRefresh />
      <header className="dhead">
        <span className="badge">{p.role}</span>
        <h1>Welcome, {p.firstName}!</h1>
        <p className="muted">{p.tagline}</p>
        {s.includesSamples && <p className="st-note"><span className="st-sample">Sample</span> Some records here are made-up examples for this demo. Your real records replace them as soon as they exist.</p>}
      </header>

      {p.consent && !p.consent.granted && p.consent.guardian && ( // the same rule as before: the box needs a guardian record
        <div className="box warn" role="status"><b>{CONSENT}</b> ({p.consent.guardian}) Until it is confirmed you can browse projects but cannot chat, book mentors or join teams.</div>
      )}

      {p.tasks.length > 0 && (
        <section className="dsec" aria-labelledby="tasks-h"><h2 id="tasks-h">Pending tasks</h2><Tasks tasks={p.tasks} /></section>
      )}

      <section className="dsec" aria-labelledby="sum-h">
        <h2 id="sum-h">Your summary</h2>
        <div className="st-kpis">
          <Link className="st-tile" href="/dashboard/projects">
            <span className="lab">Learning progress</span>
            <span className="val">{s.progress.percent}%</span>
            <div className="st-meter" role="progressbar" aria-valuenow={s.progress.percent} aria-valuemin={0} aria-valuemax={100} aria-label="Learning progress"><i style={{ width: `${s.progress.percent}%` }} /></div>
            <span className="sub">{s.progress.started ? `${s.progress.done} of ${plural(s.progress.total, "step", "steps")} in the projects you started` : "Start a project to see your progress"}</span>
          </Link>
          <Link className="st-tile" href="/dashboard/projects">
            <span className="lab">Active projects</span><span className="val">{s.activeProjects}</span>
            <span className="sub">{plural(s.completedProjects, "project", "projects")} completed</span>
          </Link>
          <Link className="st-tile" href="/dashboard/clubs">
            <span className="lab">Clubs &amp; teams</span><span className="val">{s.clubs.current}</span>
            <span className="sub">{s.clubs.total > s.clubs.current ? `${s.clubs.total} joined in all` : s.clubs.current ? "you are a member now" : "none joined yet"}</span>
          </Link>
          <Link className="st-tile" href="/dashboard/competitions">
            <span className="lab">Competitions</span><span className="val">{s.competitions.entered}</span>
            <span className="sub">{s.competitions.upcoming ? `${s.competitions.upcoming} coming up` : s.competitions.podiums ? plural(s.competitions.podiums, "podium finish", "podium finishes") : "entered so far"}</span>
          </Link>
          <Link className="st-tile" href="/dashboard/portfolio">
            <span className="lab">Certificates</span><span className="val">{s.certificates}</span>
            <span className="sub">{s.certificates ? "ready to download" : "earned so far"}</span>
          </Link>
          {p.consent && (
            <Link className="st-tile" href="/dashboard/profile">
              <span className="lab">Parent or guardian consent</span><span className="val">{p.consent.granted ? "Granted" : "Pending"}</span>
              {p.consent.guardian && <span className="sub">{p.consent.guardian}</span>}
            </Link>
          )}
        </div>
      </section>

      <section className="dsec" aria-labelledby="prog-h">
        <div className="st-head-row"><h2 id="prog-h">Your progress</h2><span className="st-note">Built only from your own records</span></div>
        <div className="st-charts">
          <ActivityHeatmap cells={p.heat} today={p.today} title="Your activity, last 12 weeks" unit={["thing done", "things done"]} />
          <WeekBars title="Steps completed per week" points={p.steps} unit={["step", "steps"]} note={`${plural(s.stepsCompleted, "step", "steps")} completed in all · ${plural(s.completedProjects, "project", "projects")} finished`} />
          <WeekBars title="Days active per week" points={p.activeDays} unit={["day", "days"]} fixedMax={7} note="Days you signed in or did something, out of 7" />
          <div className="st-chart wide">
            <h3>Learning progress</h3>
            {learning.length ? (
              <ul className="st-steps">
                {learning.map((x) => (
                  <li key={x.id} style={{ listStyle: "none", display: "flex", flexDirection: "column", gap: 4 }}>
                    <span style={{ display: "flex", flexWrap: "wrap", gap: 6, alignItems: "center" }}><b style={{ fontWeight: 600 }}>{x.title}</b> <StatusPill status={x.status} /> <SampleBadge show={x.isDemo} /></span>
                    <Progress done={x.done} total={x.total} label={`${x.title} progress`} />
                  </li>
                ))}
              </ul>
            ) : <p className="st-note">When you start a project, its progress shows here.</p>}
          </div>
        </div>
      </section>

      <section className="dsec" aria-labelledby="act-h">
        <div className="st-head-row"><h2 id="act-h">Recent activity</h2><Link className="st-link" href="/dashboard/notifications">Notifications</Link></div>
        {p.timeline.length ? <div className="st-panel"><Timeline items={p.timeline} /></div> : (
          <div className="state"><p className="muted">Your activity will show here: steps you finish, clubs you join, competitions you enter and certificates you earn.</p></div>
        )}
      </section>

      <section className="dsec" aria-labelledby="qa-h">
        <h2 id="qa-h">Quick links</h2>
        <div className="st-quick">
          <Link className="btn primary" href="/dashboard/projects">{s.activeProjects ? "Continue a project" : "Find a project"}</Link>
          <Link className="btn" href="/dashboard/portfolio">Your certificates</Link>
          <Link className="btn" href="/dashboard/competitions">Competitions</Link>
          <a className="btn" href="/contribute">Share an idea</a>
          <Link className="btn" href="/dashboard/profile">Update your profile</Link>
        </div>
      </section>
    </>
  );
}

// ---- Projects --------------------------------------------------------------------------------------------------------------------
export type ProjectsProps = { role: string; title: string; description: string; className: string | null; udise: string | null; projects: ProjectView[] };

function KitLine({ p }: { p: ProjectView }) {
  const k = p.kitCheck;
  if (k.state === "none") return <p className="st-kit">No kit needed.</p>;
  return (
    <>
      <p className="st-kit">
        {k.state === "ready" && <><b>Your school has every kit this project needs.</b></>}
        {k.state === "missing" && <><b>Your school&apos;s kit list doesn&apos;t include:</b> {k.missing.join(", ")}. Ask your lab in-charge.</>}
        {k.state === "unknown" && (k.reason === "no-udise"
          ? <>Kits needed are below. <Link className="st-link" href="/dashboard/profile">Add your school&apos;s UDISE code</Link> to check them against your school.</>
          : <>Kits needed are below. Your school&apos;s kits aren&apos;t listed yet.</>)}
      </p>
      <ul className="st-chips" aria-label="Kits this project needs">{p.kits.map((x) => <li key={x} className={k.missing.includes(x) ? "miss" : undefined}>{x}</li>)}</ul>
    </>
  );
}

export function StudentProjectsView(p: ProjectsProps) {
  const samples = p.projects.some((x) => x.isDemo);
  const count = (st: ProjectView["status"]) => p.projects.filter((x) => x.status === st).length;
  return (
    <>
      <LiveRefresh />
      <PageHead role={p.role} title={p.title} description={p.description} samples={samples} />
      {p.className && <p className="st-note">Matched to <b>{p.className}</b>{p.udise ? <> and the kits of your school (UDISE {p.udise})</> : null}.</p>}
      {!p.projects.length ? (
        p.className
          ? <Empty title="No projects yet">Your teacher will add projects for your class soon. They will show here with their steps.</Empty>
          : <Empty title="Tell us your class" action={{ href: "/dashboard/profile", label: "Add your class" }}>Add your class or course in Profile &amp; settings, and projects for your class will show here.</Empty>
      ) : (
        <>
          <p className="st-note">{count("in_progress")} in progress · {count("completed")} completed · {count("not_started")} not started</p>
          <div className="st-cards two">
            {p.projects.map((x) => (
              <article className="st-card" key={x.id} aria-labelledby={`proj-${x.id}`}>
                <div className="st-top"><h3 id={`proj-${x.id}`}>{x.title} <SampleBadge show={x.isDemo} /></h3><StatusPill status={x.status} /></div>
                {x.summary && <p style={{ margin: 0 }}>{x.summary}</p>}
                <KitLine p={x} />
                {x.total > 0 && <Progress done={x.done} total={x.total} label={`${x.title} progress`} />}
                {x.total > 0 ? (
                  <ul className="st-steps" aria-label={`Steps of ${x.title}`}>
                    {x.steps.map((st) => <StepToggle key={st.id} stepId={st.id} position={st.position} title={st.title} detail={st.detail} done={st.done} />)}
                  </ul>
                ) : <p className="st-note">The steps for this project will be added soon.</p>}
                <p className="st-meta">
                  {x.startedAt && <span>Started {fmtDate(x.startedAt)}</span>}
                  {x.completedAt && <span>Completed {fmtDate(x.completedAt)}</span>}
                  {!x.forYourClass && <span>From your earlier class</span>}
                </p>
                {x.catalogueUrl && <a className="st-link" href={x.catalogueUrl} target="_blank" rel="noopener noreferrer">About this project in RoboValley Projects<span aria-hidden="true"> ↗</span><span className="sr"> (opens in a new tab)</span></a>}
              </article>
            ))}
          </div>
        </>
      )}
    </>
  );
}

// ---- Mentors ---------------------------------------------------------------------------------------------------------------------
export type MentorsProps = { role: string; title: string; description: string; mentors: MentorView[]; consentPending: boolean };

export function StudentMentorsView(p: MentorsProps) {
  const samples = p.mentors.some((m) => m.isDemo);
  return (
    <>
      <LiveRefresh />
      <PageHead role={p.role} title={p.title} description={p.description} samples={samples} />
      {p.consentPending && <div className="box warn" role="status"><b>{CONSENT}</b> Until it is confirmed you can&apos;t book or chat with mentors.</div>}
      {!p.mentors.length ? (
        <Empty title="No mentor yet">When your teacher connects you with a mentor, they will show here with the subjects they help with.</Empty>
      ) : (
        <div className="st-cards two">
          {p.mentors.map((m) => (
            <article className="st-card" key={m.id} aria-labelledby={`mentor-${m.id}`}>
              <div className="st-top"><h3 id={`mentor-${m.id}`}>{m.name} <SampleBadge show={m.isDemo} /></h3>{m.assignedAt && <span className="st-note">Your mentor since {fmtDate(m.assignedAt)}</span>}</div>
              {m.subjects.length > 0 && <ul className="st-chips" aria-label="Subjects">{m.subjects.map((x) => <li key={x}>{x}</li>)}</ul>}
              <p className="st-meta">
                {m.experience && <span>Experience: <b>{m.experience}</b></span>}
                {m.hours && <span>Hours a month: <b>{m.hours}</b></span>}
                {m.languages.length > 0 && <span>Speaks: <b>{m.languages.join(", ")}</b></span>}
              </p>
              {m.note && <p style={{ margin: 0 }}>{m.note}</p>}
            </article>
          ))}
        </div>
      )}
      <section className="st-panel" aria-labelledby="reach-h">
        <h2 id="reach-h" style={{ fontSize: "1rem", margin: "0 0 6px" }}>How to reach your mentor</h2>
        <p className="st-note">Ask your teacher or lab in-charge to set up a session with your mentor. For your safety, mentors&apos; phone numbers and email addresses aren&apos;t shown here.</p>
      </section>
    </>
  );
}

// ---- Clubs & teams ---------------------------------------------------------------------------------------------------------------
export type ClubsProps = { role: string; title: string; description: string; clubs: ClubView[] };

function ClubCard({ c }: { c: ClubView }) {
  const coming = c.activities.filter((a) => a.upcoming).reverse();
  const past = c.activities.filter((a) => !a.upcoming);
  return (
    <article className="st-card" aria-labelledby={`club-${c.id}`}>
      <div className="st-top">
        <h3 id={`club-${c.id}`}>{c.name} <SampleBadge show={c.isDemo} /></h3>
        <span className="st-pill">{c.kind === "team" ? "Team" : "Club"}{c.role === "captain" ? " · Captain" : ""}</span>
      </div>
      {c.description && <p style={{ margin: 0 }}>{c.description}</p>}
      <p className="st-meta"><span>Joined {fmtDate(c.joinedOn)}</span>{c.leftOn && <span>Left {fmtDate(c.leftOn)}</span>}</p>
      {c.achievement && <p style={{ margin: 0 }}><b>Achievement:</b> {c.achievement}</p>}
      {coming.length > 0 && (
        <div><h4 style={{ margin: "0 0 4px", fontSize: ".9rem" }}>Coming up</h4>
          <ul className="st-meta" style={{ flexDirection: "column" }}>{coming.map((a) => <li key={a.id}><b>{fmtDate(a.heldOn)}</b> · {a.title}{a.detail ? ` – ${a.detail}` : ""}</li>)}</ul></div>
      )}
      {past.length > 0 && (
        <div><h4 style={{ margin: "0 0 4px", fontSize: ".9rem" }}>Activities</h4>
          <ul className="st-meta" style={{ flexDirection: "column" }}>{past.slice(0, 6).map((a) => <li key={a.id}><b>{fmtDate(a.heldOn)}</b> · {a.title}</li>)}</ul>
          {past.length > 6 && <p className="st-note">and {plural(past.length - 6, "earlier activity", "earlier activities")}</p>}</div>
      )}
      {c.certificates.map((x) => <div key={x.id} className="st-head-row"><span>Certificate: <b>{x.title}</b> <SampleBadge show={x.isDemo} /></span><DownloadLink href={x.downloadUrl} label="Download" type={x.fileType} /></div>)}
    </article>
  );
}

export function StudentClubsView(p: ClubsProps) {
  const now = p.clubs.filter((c) => c.current);
  const before = p.clubs.filter((c) => !c.current);
  return (
    <>
      <LiveRefresh />
      <PageHead role={p.role} title={p.title} description={p.description} samples={p.clubs.some((c) => c.isDemo)} />
      {!p.clubs.length ? (
        <Empty title="No clubs or teams yet">When you join a club or a project team, it will show here with its activities and your achievements.</Empty>
      ) : (
        <>
          {now.length > 0 && <section className="dsec" aria-labelledby="clubs-now"><h2 id="clubs-now">Your clubs and teams</h2><div className="st-cards two">{now.map((c) => <ClubCard key={c.id} c={c} />)}</div></section>}
          {before.length > 0 && <section className="dsec" aria-labelledby="clubs-before"><h2 id="clubs-before">Earlier</h2><div className="st-cards two">{before.map((c) => <ClubCard key={c.id} c={c} />)}</div></section>}
        </>
      )}
    </>
  );
}

// ---- Competitions ----------------------------------------------------------------------------------------------------------------
export type CompetitionsProps = { role: string; title: string; description: string; competitions: CompetitionView[] };
const COMP_STATUS: Record<CompetitionView["status"], { label: string; cls: string; icon: string }> = {
  upcoming: { label: "Upcoming", cls: "soon", icon: "◷" }, ongoing: { label: "Taking place now", cls: "prog", icon: "◐" }, completed: { label: "Completed", cls: "done", icon: "✓" },
};

export function StudentCompetitionsView(p: CompetitionsProps) {
  return (
    <>
      <LiveRefresh />
      <PageHead role={p.role} title={p.title} description={p.description} samples={p.competitions.some((c) => c.isDemo)} />
      {!p.competitions.length ? (
        <Empty title="No competitions yet">When you enter a competition, it will show here with its date, your team and, once published, your result.</Empty>
      ) : (
        <div className="st-cards two">
          {p.competitions.map((c) => {
            const st = COMP_STATUS[c.status];
            return (
              <article className="st-card" key={c.id} aria-labelledby={`comp-${c.id}`}>
                <div className="st-top"><h3 id={`comp-${c.id}`}>{c.name} <SampleBadge show={c.isDemo} /></h3><span className={`st-pill ${st.cls}`}><span aria-hidden="true">{st.icon}</span>{st.label}</span></div>
                <p className="st-meta">
                  <span>{fmtDate(c.startsOn)}{c.endsOn && c.endsOn !== c.startsOn ? ` to ${fmtDate(c.endsOn)}` : ""}</span>
                  {c.location && <span>{c.location}</span>}
                  {c.teamName && <span>Team <b>{c.teamName}</b></span>}
                </p>
                <p style={{ margin: 0 }}><b>Result:</b> {c.resultsPublished ? (c.result ?? "Not given") : c.status === "upcoming" ? "after the competition" : "not published yet"}</p>
                {c.achievement && <p style={{ margin: 0 }}><b>Achievement:</b> {c.achievement}</p>}
                {c.certificates.map((x) => <div key={x.id} className="st-head-row"><span>Certificate: <b>{x.title}</b> <SampleBadge show={x.isDemo} /></span><DownloadLink href={x.downloadUrl} label="Download" type={x.fileType} /></div>)}
              </article>
            );
          })}
        </div>
      )}
    </>
  );
}

// ---- Portfolio & certificates ----------------------------------------------------------------------------------------------------
export type PortfolioProps = {
  role: string; title: string; description: string; certificates: CertificateView[]; completedProjects: ProjectView[];
  workSamples: WorkSample[]; documents: DocumentItem[];
};

export function StudentPortfolioView(p: PortfolioProps) {
  const samples = [p.certificates, p.completedProjects, p.workSamples, p.documents].some((rows) => rows.some((x) => x.isDemo));
  return (
    <>
      <LiveRefresh />
      <PageHead role={p.role} title={p.title} description={p.description} samples={samples} />
      <section className="dsec" aria-labelledby="pf-cert">
        <h2 id="pf-cert">Certificates</h2>
        {p.certificates.length
          ? <ul className="st-cards two" style={{ listStyle: "none", margin: 0, padding: 0 }}>{p.certificates.map((c) => <CertificateRow key={c.id} c={c} />)}</ul>
          : <div className="state"><p className="muted">No certificates yet. Certificates you earn in clubs, competitions and projects will appear here, ready to download.</p></div>}
      </section>
      <section className="dsec" aria-labelledby="pf-proj">
        <h2 id="pf-proj">Finished projects</h2>
        {p.completedProjects.length ? (
          <div className="st-panel"><ol className="st-timeline">{p.completedProjects.map((x) => (
            <li key={x.id}><span className="when">Completed {fmtDate(x.completedAt)}</span><b><Link href="/dashboard/projects">{x.title}</Link> <SampleBadge show={x.isDemo} /></b><span className="what">All {x.total} steps done</span></li>
          ))}</ol></div>
        ) : <div className="state"><p className="muted">Projects you finish will be listed here.</p></div>}
      </section>
      <section className="dsec" aria-labelledby="pf-work">
        <h2 id="pf-work">Work samples</h2>
        {p.workSamples.length ? (
          <ul className="st-cards two" style={{ listStyle: "none", margin: 0, padding: 0 }}>{p.workSamples.map((w) => (
            <li className="st-card" key={w.key} style={{ gap: 6 }}>
              <div className="st-top"><h3>{w.title} <SampleBadge show={w.isDemo} /></h3>
                {w.downloadUrl && w.fileType && <DownloadLink href={w.downloadUrl} label="Download" type={w.fileType} />}</div>
              {w.detail && <p style={{ margin: 0 }}>{w.detail}</p>}
              <p className="st-meta">{w.at && <span>{fmtDate(w.at)}</span>}
                {w.href && (w.external
                  ? <a className="st-link" href={w.href} target="_blank" rel="noopener noreferrer">Open<span className="sr"> {w.title} (opens in a new tab)</span></a>
                  : <Link className="st-link" href={w.href}>View<span className="sr"> {w.title}</span></Link>)}</p>
            </li>
          ))}</ul>
        ) : <div className="state"><p className="muted">Your work will appear here: ideas of yours that were published, and work your teacher adds to your portfolio.</p></div>}
      </section>
      <section className="dsec" aria-labelledby="pf-docs">
        <h2 id="pf-docs">Documents</h2>
        {p.documents.length ? (
          <ul className="tasks">{p.documents.map((d) => (
            <li key={d.key}><div><b>{d.title} <SampleBadge show={d.isDemo} /></b><span>{[d.fileType, fmtSize(d.size), fmtDate(d.at)].filter(Boolean).join(" · ")}</span></div>
              <DownloadLink href={d.downloadUrl} label="Download" type={d.fileType} /></li>
          ))}</ul>
        ) : <div className="state"><p className="muted">No documents yet. Files you attach to your published ideas, and documents added to your portfolio, will be here to download.</p></div>}
      </section>
    </>
  );
}

// ---- Notifications ---------------------------------------------------------------------------------------------------------------
export type NotificationsProps = { tasks: Task[]; notices: Notice[] };

export function StudentNotificationsView(p: NotificationsProps) {
  const coming = p.notices.filter((n) => n.upcoming);
  const updates = p.notices.filter((n) => !n.upcoming);
  return (
    <>
      <LiveRefresh />
      <header className="dhead"><h1>Notifications</h1><p className="muted">What&apos;s coming up and what changed for you.</p>
        {p.notices.some((n) => n.isDemo) && <p className="st-note"><span className="st-sample">Sample</span> Some notifications come from made-up example records for this demo.</p>}</header>
      {p.tasks.length > 0 && <section className="dsec" aria-labelledby="n-acct"><h2 id="n-acct">Your account</h2><Tasks tasks={p.tasks} /></section>}
      <section className="dsec" aria-labelledby="n-soon">
        <h2 id="n-soon">Coming up</h2>
        {coming.length ? <div className="st-panel"><Timeline items={coming} /></div> : <div className="state"><p className="muted">Nothing in the next two weeks.</p></div>}
      </section>
      <section className="dsec" aria-labelledby="n-upd">
        <h2 id="n-upd">Updates</h2>
        {updates.length ? <div className="st-panel"><Timeline items={updates} /></div> : (
          <div className="state"><p className="muted">No updates right now. We&apos;ll tell you here about new projects for your class, results, certificates and your published ideas.</p></div>
        )}
      </section>
    </>
  );
}
