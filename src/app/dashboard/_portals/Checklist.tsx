"use client";

import { useState } from "react";

/**
 * "Your first month" on a portal's Home: one tick box per line, saved for this person and role (POST /api/portal/checklist; the server
 * checks the role is theirs). A tick that could not be saved is undone and says so. ready = false: nothing can be saved yet.
 */
export default function Checklist({ role, items, initial, ready }: { role: string; items: string[]; initial: number[]; ready: boolean }) {
  const [done, setDone] = useState<Set<number>>(new Set(initial));
  const [error, setError] = useState("");

  async function toggle(i: number, on: boolean) {
    setError("");
    setDone((d) => { const n = new Set(d); if (on) n.add(i); else n.delete(i); return n; });
    try {
      const r = await fetch("/api/portal/checklist", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ role, item: i, done: on }) });
      if (!r.ok) throw new Error();
    } catch {
      setDone((d) => { const n = new Set(d); if (on) n.delete(i); else n.add(i); return n; });
      setError("That tick couldn't be saved. Please try again.");
    }
  }

  return (
    <div className="rvp-chk">
      {items.map((m, i) => (
        <label key={m} className={done.has(i) ? "done" : undefined}>
          <input type="checkbox" checked={done.has(i)} disabled={!ready} onChange={(e) => toggle(i, e.target.checked)} />
          <span>{m}</span>
        </label>
      ))}
      <p className="muted rvp-small">{ready ? `${[...done].filter((i) => i < items.length).length} of ${items.length} done` : "Your ticks can't be saved yet. Please check back soon."}</p>
      {error && <p role="alert" className="rvp-err">{error}</p>}
    </div>
  );
}
