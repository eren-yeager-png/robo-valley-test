// "Your progress" (st-charts) on the Student Portal home: an overview (progress ring, message, totals, last active, Continue), the
// newest achievement with the current project's steps as milestones and the next goal, and a short message with Explore Projects.
// Everything it shows comes in its props, already loaded for the signed-in student only (pages.tsx); see stChartsModel.ts for the rules.
// No learning-hours tile (time spent is not recorded), no period selector (every figure is all-time), no badges or levels (none exist).
import type { CSSProperties, ReactNode } from "react";
import Link from "next/link";
import type { ActivityEvent, HomeSummary } from "../../../../lib/student/analytics";
import type { ProjectView } from "../../../../lib/student/records";
import { SampleBadge, fmtDate, plural } from "../parts";
import { agoText, progressModel, type ProgressModel } from "./stChartsModel";
import "./st-charts.css";

export type StChartsProps = {
  summary: HomeSummary; projects: ProjectView[];
  /** The newest thing the student did (the home's timeline is newest first), for "Last active". */
  lastActivity: ActivityEvent | null | undefined;
  /** The newest certificate, published competition result or finished project (pages.tsx, from activityEvents), or null. */
  achievement: ActivityEvent | null;
  today: string;
};

// ---- icons: decorative (aria-hidden), drawn with the section's own colours -------------------------------------------------------
const Svg = ({ children, box = 24, cls }: { children: ReactNode; box?: number; cls?: string }) => (
  <svg viewBox={`0 0 ${box} ${box}`} className={cls} aria-hidden="true" focusable="false">{children}</svg>
);
const Line = { fill: "none", stroke: "currentColor", strokeWidth: 2, strokeLinecap: "round", strokeLinejoin: "round" } as const;
const IconChart = () => <Svg><g fill="currentColor"><rect x="3" y="12" width="4" height="9" rx="1.5" /><rect x="10" y="7" width="4" height="14" rx="1.5" /><rect x="17" y="3" width="4" height="18" rx="1.5" /></g></Svg>;
const IconCap = () => <Svg><g fill="currentColor"><path d="M12 3 1 8.5 12 14l9-4.5V16h2V8.5L12 3z" /><path d="M5 12.2V16c0 1.8 3.1 3.5 7 3.5s7-1.7 7-3.5v-3.8l-7 3.5-7-3.5z" /></g></Svg>;
const IconSteps = ({ cls }: { cls: string }) => <Svg cls={cls}><g {...Line}><circle cx="12" cy="12" r="9" /><path d="m8 12.5 2.8 2.8L16.5 9.5" /></g></Svg>;
const IconBox = ({ cls }: { cls: string }) => <Svg cls={cls}><g {...Line}><path d="M12 2.8 20.5 7.5v9L12 21.2 3.5 16.5v-9L12 2.8z" /><path d="M3.8 7.6 12 12l8.2-4.4M12 12v9" /></g></Svg>;
const IconAward = ({ cls }: { cls: string }) => <Svg cls={cls}><g {...Line}><circle cx="12" cy="9" r="6" /><path d="m8.5 13.8-1.5 7.2 5-2.6 5 2.6-1.5-7.2" /></g></Svg>;
const IconCalendar = () => <Svg><g {...Line}><rect x="3.5" y="5" width="17" height="15.5" rx="2.5" /><path d="M3.5 10h17M8 3v4M16 3v4" /></g></Svg>;
const IconPlay = () => <Svg><path d="M7 4.5v15l12.5-7.5z" fill="currentColor" /></Svg>;
const IconArrow = () => <Svg><path d="M5 12h14M13 6l6 6-6 6" {...Line} strokeWidth={2.4} /></Svg>;
const IconTrophy = () => (
  <Svg box={48}>
    <path className="st-charts__gold" d="M14 6h20v10a10 10 0 0 1-20 0V6z" /><path className="st-charts__gold-line" d="M14 9H7v3a8 8 0 0 0 8 8M34 9h7v3a8 8 0 0 1-8 8" />
    <path className="st-charts__gold-deep" d="M21 26h6v7h-6z" /><rect className="st-charts__gold" x="14" y="33" width="20" height="7" rx="2" />
    <path className="st-charts__white" d="m24 9 1.6 3.3 3.6.5-2.6 2.5.6 3.6L24 17.2l-3.2 1.7.6-3.6-2.6-2.5 3.6-.5z" />
  </Svg>
);
const IconMedal = () => (
  <Svg box={64}>
    <path className="st-charts__gold-deep" d="m20 40-6 20 10-5 6 7 4-18zM44 40l6 20-10-5-6 7-4-18z" /><circle className="st-charts__gold" cx="32" cy="28" r="20" />
    <circle className="st-charts__ring-line" cx="32" cy="28" r="14" /><path className="st-charts__white" d="m32 17 3.4 6.9 7.6 1.1-5.5 5.4 1.3 7.6L32 34.4 25.2 38l1.3-7.6-5.5-5.4 7.6-1.1z" />
  </Svg>
);
const IconTarget = () => (
  <Svg box={48}><g fill="none" stroke="currentColor" strokeWidth={3.2} strokeLinecap="round" strokeLinejoin="round"><circle cx="22" cy="26" r="17" /><circle cx="22" cy="26" r="10" /><path d="m22 26 16-16M32 9.5l6 .5.5 6" /></g><circle cx="22" cy="26" r="3.5" fill="currentColor" /></Svg>
);
const IconBulb = () => (
  <Svg box={48}>
    <path className="st-charts__gold" d="M24 4a15 15 0 0 0-9 27c1.8 1.4 3 3.4 3 5.6V38h12v-1.4c0-2.2 1.2-4.2 3-5.6A15 15 0 0 0 24 4z" />
    <rect className="st-charts__gold-deep" x="18" y="38.5" width="12" height="3.5" rx="1.4" /><rect className="st-charts__gold-deep" x="19.5" y="43" width="9" height="3" rx="1.4" />
    <path className="st-charts__shine" d="M19 22c1-3 3-4.5 5-4.5" />
  </Svg>
);

// ---- parts -----------------------------------------------------------------------------------------------------------------------
const R = 62;
const LEN = Math.round(2 * Math.PI * R * 100) / 100;

/** The overall progress ring (blue to teal). The ring as a whole is the image; its label says the number for screen readers. */
function Ring({ percent }: { percent: number }) {
  const style = { "--stc-len": LEN, "--stc-off": Math.round(LEN * (1 - percent / 100) * 100) / 100 } as CSSProperties;
  return (
    <div className="st-charts__ring" role="img" aria-label={`Overall progress ${percent} percent`}>
      <svg viewBox="0 0 148 148" aria-hidden="true" focusable="false">
        <defs><linearGradient id="stc-ring-grad" x1="0" y1="0" x2="1" y2="1"><stop offset="0" className="st-charts__stop-a" /><stop offset="1" className="st-charts__stop-b" /></linearGradient></defs>
        <circle className="st-charts__track" cx="74" cy="74" r={R} />
        {percent > 0 && <circle className="st-charts__arc" cx="74" cy="74" r={R} stroke="url(#stc-ring-grad)" style={style} />}
      </svg>
      <div className="st-charts__pct" aria-hidden="true"><IconCap /><b>{percent}%</b><span>Completed</span></div>
    </div>
  );
}

const Bar = ({ percent, label }: { percent: number; label?: string }) => (
  <div className="st-charts__bar" {...(label ? { role: "progressbar", "aria-valuenow": percent, "aria-valuemin": 0, "aria-valuemax": 100, "aria-label": label } : { "aria-hidden": true })}>
    <i style={{ "--stc-pct": `${percent}%` } as CSSProperties} />
  </div>
);

function Tile({ icon, value, label, hint, href }: { icon: ReactNode; value: number; label: string; hint: string; href: string }) {
  return <li><Link className="st-charts__tile" href={href}>{icon}<span className="st-charts__val">{value}</span><span className="st-charts__lab">{label}</span><span className="st-charts__hint">{hint}</span></Link></li>;
}

function Overview({ m }: { m: ProgressModel }) {
  return (
    <div className="st-charts__card st-charts__overview">
      <Ring percent={m.percent} />
      <div className="st-charts__msg">
        <h3>{m.headline}</h3>
        <p>{m.message}</p>
        <Bar percent={m.percent} />
        <p className="st-charts__barline">
          {m.total ? <span><b>{m.percent}%</b> · {m.done} of {plural(m.total, "step", "steps")} in the projects you started</span> : <span><b>0%</b> · no project started yet</span>}
        </p>
      </div>
      <ul className="st-charts__tiles" aria-label="Your totals">
        <Tile icon={<IconSteps cls="ic-blue" />} value={m.steps} label="Steps completed" hint={m.steps ? "in all your projects" : "Tick a step on Projects to count it"} href="/dashboard/projects" />
        <Tile icon={<IconBox cls="ic-teal" />} value={m.finished} label="Projects finished"
          hint={m.finished ? (m.allDone ? `all ${m.projects} projects` : `of ${plural(m.projects, "project", "projects")}`) : "Finish every step of a project"} href="/dashboard/portfolio" />
        <Tile icon={<IconAward cls="ic-purple" />} value={m.certificates} label="Certificates earned" hint={m.certificates ? "ready to download" : "Earned in projects, clubs and competitions"} href="/dashboard/portfolio" />
      </ul>
      <div className="st-charts__foot">
        <p className="st-charts__last"><IconCalendar />{m.lastActive ? <span>Last active: <b>{agoText(m.lastActive.daysAgo)}</b></span> : <span>No activity yet: your first step will show here</span>}</p>
        <Link className="btn st-charts__cta" href={m.cta.href}><IconPlay />{m.cta.label}<IconArrow /></Link>
      </div>
    </div>
  );
}

function Recent({ a }: { a: ActivityEvent | null }) {
  if (!a) {
    return (
      <div className="st-charts__recent is-empty"><IconMedal />
        <div className="st-charts__txt"><h4>Recent achievement</h4><b>No achievements yet</b><span className="st-charts__what">Complete your first project to earn an achievement.</span></div>
      </div>
    );
  }
  return (
    <div className="st-charts__recent"><IconMedal />
      <div className="st-charts__txt">
        <h4>Recent achievement</h4>
        <b>{a.title} <SampleBadge show={a.isDemo} /></b>
        {a.detail && <span className="st-charts__what">{a.detail}</span>}
        <span className="st-charts__when"><IconCalendar />{fmtDate(a.at)}</span>
      </div>
    </div>
  );
}

function Milestones({ m }: { m: ProgressModel }) {
  const p = m.current;
  if (!p || !m.milestones.length) return null;
  const now = m.milestones.find((x) => x.state === "now");
  const said = { done: "done", now: "your next step", todo: "to do" } as const;
  return (
    <div className="st-charts__miles">
      <h4>Your milestones</h4>
      <span className="st-charts__name">{p.title} <SampleBadge show={p.isDemo} /></span>
      <ol className="st-charts__steps" aria-label={`Steps of ${p.title}`}>
        {m.milestones.map((x) => (
          <li key={x.position} className={x.state === "done" ? "is-done" : x.state === "now" ? "is-now" : undefined} {...(x.state === "now" ? { "aria-current": "step" as const } : {})}>
            <span className="st-charts__dot" aria-hidden="true">{x.state === "done" ? "✓" : x.position}</span>
            <span className="st-charts__step-name" aria-hidden="true">{x.title}</span>
            <span className="sr">Step {x.position}: {x.title}, {said[x.state]}</span>
          </li>
        ))}
      </ol>
      <p className="st-charts__cap">{now ? <><b>Step {now.position} of {p.total}:</b> {now.title}</> : <b>All {plural(p.total, "step", "steps")} done</b>}</p>
    </div>
  );
}

function NextGoal({ m }: { m: ProgressModel }) {
  const g = m.goal;
  let body: ReactNode;
  if (g.kind === "all-done") {
    body = <><b>All your projects are finished</b><Bar percent={100} /><span className="st-charts__count"><b>{g.finished} / {g.projects}</b> projects · new ones show here when your teacher adds them</span></>;
  } else if (g.kind === "none") {
    body = <><b>Find a project for your class</b><span className="st-charts__count">Projects for your class will show on Projects.</span></>;
  } else {
    const p = g.project;
    body = <><b>{g.kind === "finish" ? "Finish" : "Start"} {p.title}</b><Bar percent={p.percent} label={`${p.title} progress`} /><span className="st-charts__count"><b>{p.done} / {p.total}</b> steps</span></>;
  }
  return <div className="st-charts__goal"><IconTarget /><div className="st-charts__txt"><h4>Next goal</h4>{body}</div></div>;
}

/** The section. Its heading keeps the id the home page's other sections are linked to (prog-h). */
export default function StCharts({ summary, projects, lastActivity, achievement, today }: StChartsProps) {
  const m = progressModel(summary, projects, lastActivity, today);
  return (
    <section className="dsec st-charts" aria-labelledby="prog-h">
      <div className="st-charts__head">
        <div className="st-charts__titlebox">
          <span className="st-charts__icon" aria-hidden="true"><IconChart /></span>
          <div><h2 id="prog-h" className="st-charts__title">Your progress</h2><p className="st-charts__sub">Track your learning journey and achievements</p></div>
        </div>
        <span className="st-note">Built only from your own records</span>
      </div>
      <Overview m={m} />
      <section className="st-charts__card st-charts__ach" aria-labelledby="stc-ach-h">
        <div className="st-charts__ach-head">
          <div className="st-charts__ach-title"><IconTrophy /><div><h3 id="stc-ach-h">Achievements &amp; Milestones</h3><p>Celebrate your milestones and keep going!</p></div></div>
          {achievement && <Link className="st-charts__link" href="/dashboard/portfolio">View All<span className="sr"> achievements in Portfolio &amp; certificates</span><IconArrow /></Link>}
        </div>
        <div className="st-charts__ach-grid"><Recent a={achievement} /><Milestones m={m} /><NextGoal m={m} /></div>
      </section>
      <div className="st-charts__card st-charts__motivate">
        <IconBulb />
        <div className="st-charts__txt"><h3>{m.motivate.title}</h3><p>{m.motivate.text}</p></div>
        <Link className="btn st-charts__cta" href="/dashboard/projects">Explore Projects<IconArrow /></Link>
      </div>
    </section>
  );
}
