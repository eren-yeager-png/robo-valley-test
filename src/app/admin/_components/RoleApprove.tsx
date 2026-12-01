"use client";

import { useRef, useState } from "react";
import { useRouter } from "next/navigation";

/** Role verification's button for one person: Approve their role. The admin-only route decides; the page then refreshes. */
export default function RoleApprove({ userId, name, roleLabel }: { userId: string; name: string; roleLabel: string }) {
  const router = useRouter();
  const busyRef = useRef(false);
  const [busy, setBusy] = useState(false);
  const [msg, setMsg] = useState("");

  async function approve() {
    if (busyRef.current) return;
    busyRef.current = true; setBusy(true); setMsg("");
    try {
      const res = await fetch("/api/admin/role-verification", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ userId }) });
      const data = await res.json().catch(() => ({}));
      if (data.success) { setMsg(String(data.message ?? "Saved.")); router.refresh(); return; }
      setMsg(typeof data.message === "string" && data.message ? data.message : "We could not save the decision. Please try again.");
    } catch {
      setMsg("We could not reach the server. Please try again.");
    } finally {
      busyRef.current = false; setBusy(false);
    }
  }

  return (
    <div>
      <button type="button" className="btn primary" disabled={busy} onClick={approve} aria-label={`Approve ${name} as ${roleLabel}`}>{busy ? "Saving..." : "Approve"}</button>
      {msg && <p className="adm-sub" role="status">{msg}</p>}
    </div>
  );
}
