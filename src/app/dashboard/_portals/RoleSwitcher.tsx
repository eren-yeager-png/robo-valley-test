"use client";

import { useState } from "react";
import { useRouter } from "next/navigation";

/**
 * The portal header's role switcher, shown only to a person who holds more than one role. The server checks the chosen role against
 * the database (POST /api/portal/role, 403 for a role they do not hold) and remembers it as the last role used; the page then reloads
 * on that role's Home.
 */
export default function RoleSwitcher({ roles, active }: { roles: Array<{ code: string; label: string }>; active: string }) {
  const router = useRouter();
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");

  async function change(code: string) {
    if (code === active) return;
    setBusy(true); setError("");
    try {
      const r = await fetch("/api/portal/role", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ role: code }) });
      if (!r.ok) throw new Error();
      router.push("/dashboard");
      router.refresh(); // the layout reads the new role on the server
      setBusy(false);
    } catch {
      setBusy(false);
      setError("Couldn't switch. Please try again.");
    }
  }

  return (
    <div className="rvp-switch-wrap">
      <label className="rvp-switch">
        <span>Role</span>
        <select value={active} disabled={busy} onChange={(e) => change(e.target.value)} aria-describedby={error ? "rvp-switch-err" : undefined}>
          {roles.map((r) => <option key={r.code} value={r.code}>{r.label}</option>)}
        </select>
      </label>
      {error && <span id="rvp-switch-err" role="alert" className="rvp-switch-err">{error}</span>}
    </div>
  );
}
