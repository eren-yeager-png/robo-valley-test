// Small presentational pieces of the Student Dashboard pages. Synchronous and free of data access: the pages load the student's own
// records first (src/lib/student/records.ts) and hand them in, so these render the same on the server, in tests and in the demo.
import Link from "next/link";
import type { ProjectStatus } from "../../../lib/student/records";

const isDate = (s: string) => /^\d{4}-\d{2}-\d{2}$/.test(s);
/** "3 Nov 2026" for a date (YYYY-MM-DD) or a timestamp, in India. */
export function fmtDate(v: string | null | undefined): string {
  if (!v) return "";
  return isDate(v)
    ? new Date(`${v}T00:00:00Z`).toLocaleDateString("en-IN", { timeZone: "UTC", day: "numeric", month: "short", year: "numeric" })
    : new Date(v).toLocaleDateString("en-IN", { timeZone: "Asia/Kolkata", day: "numeric", month: "short", year: "numeric" });
}
/** "3 Nov" (no year). */
export function fmtDayMonth(v: string): string {
  return isDate(v)
    ? new Date(`${v}T00:00:00Z`).toLocaleDateString("en-IN", { timeZone: "UTC", day: "numeric", month: "short" })
    : new Date(v).toLocaleDateString("en-IN", { timeZone: "Asia/Kolkata", day: "numeric", month: "short" });
}
export const plural = (n: number, one: string, many: string) => `${n} ${n === 1 ? one : many}`;
export function fmtSize(bytes: number | null): string {
  if (bytes == null) return "";
  return bytes < 1024 ? `${bytes} B` : bytes < 1024 * 1024 ? `${Math.round(bytes / 1024)} KB` : `${(bytes / (1024 * 1024)).toFixed(1)} MB`;
}

/** Marks a sample (demo) record. Real records never carry it. */
export function SampleBadge({ show }: { show: boolean }) {
  return show ? <span className="st-sample" title="Sample data for this demo, not a real record">Sample</span> : null;
}

/** The page heading every Student Dashboard page uses (the same as the other dashboard pages). */
export function PageHead({ role, title, description, samples }: { role: string; title: string; description: string; samples?: boolean }) {
  return (
    <header className="dhead">
      <span className="badge">{role}</span>
      <h1>{title}</h1>
      <p className="muted">{description}</p>
      {samples && <p className="st-note"><span className="st-sample">Sample</span> Records marked Sample are made-up examples for this demo. Your real records replace them as soon as they exist.</p>}
    </header>
  );
}

/** A friendly empty state: what will appear here and who adds it. Never names tables or anything technical. */
export function Empty({ title, children, action }: { title: string; children: React.ReactNode; action?: { href: string; label: string } }) {
  return (
    <section className="state" aria-label={title}>
      <h2>{title}</h2>
      <p className="muted">{children}</p>
      {action && <Link className="btn" href={action.href}>{action.label}</Link>}
    </section>
  );
}

const STATUS: Record<ProjectStatus, { label: string; cls: string; icon: string }> = {
  not_started: { label: "Not started", cls: "", icon: "○" },
  in_progress: { label: "In progress", cls: "prog", icon: "◐" },
  completed: { label: "Completed", cls: "done", icon: "✓" },
};
/** A project's status: an icon and a word, never colour alone. */
export function StatusPill({ status }: { status: ProjectStatus }) {
  const s = STATUS[status];
  return <span className={`st-pill ${s.cls}`}><span aria-hidden="true">{s.icon}</span>{s.label}</span>;
}

/** Progress as a bar plus the words ("3 of 6 steps · 50%"). */
export function Progress({ done, total, label }: { done: number; total: number; label: string }) {
  const pct = total ? Math.round((done * 100) / total) : 0;
  return (
    <div className="st-progress">
      <div className="st-meter" role="progressbar" aria-valuenow={pct} aria-valuemin={0} aria-valuemax={100} aria-label={label}><i style={{ width: `${pct}%` }} /></div>
      <span>{plural(done, "step", "steps")} of {total} · {pct}%</span>
    </div>
  );
}

/** A download through the student's own, owner-checked endpoint. */
export function DownloadLink({ href, label, type }: { href: string; label: string; type: string }) {
  return <a className="btn" href={href} download>{label}<span className="sr"> ({type})</span></a>;
}
