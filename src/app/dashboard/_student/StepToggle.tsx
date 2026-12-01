"use client";

// One project step on the Projects page. The square button marks the step done (or not done again) for the signed-in student only:
// POST /api/student/progress with the step's id; the server takes the student from the session and checks the step is theirs to
// see. The page then reloads its data, so the progress bar, the status and the home page's figures follow.
import { useState } from "react";
import { useRouter } from "next/navigation";

export default function StepToggle({ stepId, position, title, detail, done, disabled }: {
  stepId: number; position: number; title: string; detail: string; done: boolean; disabled?: boolean;
}) {
  const router = useRouter();
  const [on, setOn] = useState(done);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  // the page's fresh data wins after a reload (React's "adjust state when a prop changes", without an effect)
  const [seen, setSeen] = useState(done);
  if (seen !== done) { setSeen(done); setOn(done); }

  async function toggle() {
    if (busy || disabled) return;
    const next = !on;
    setBusy(true);
    setError("");
    setOn(next);
    try {
      const r = await fetch("/api/student/progress", {
        method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ stepId, done: next }),
      });
      if (r.status === 401) { router.replace("/login"); return; }
      if (!r.ok) throw new Error(String(r.status));
      router.refresh();
    } catch {
      setOn(!next);
      setError("That didn't save. Please try again.");
    } finally {
      setBusy(false);
    }
  }

  return (
    <li className={`st-step${on ? " is-done" : ""}`}>
      <button type="button" className="st-tick" aria-pressed={on} disabled={busy || disabled} onClick={toggle}
        aria-label={`Step ${position} done: ${title}`} title={on ? "Done. Press to mark as not done." : "Press when you have done this step."}>
        <span aria-hidden="true">{on ? "✓" : ""}</span>
      </button>
      <div className="st-step-text">
        <b>{position}. {title}</b>
        {detail && <span>{detail}</span>}
        {error && <p className="st-err" role="alert">{error}</p>}
      </div>
    </li>
  );
}
