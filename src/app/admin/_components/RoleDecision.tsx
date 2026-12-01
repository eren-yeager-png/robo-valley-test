"use client";

import { useRef, useState } from "react";
import { useRouter } from "next/navigation";

/** Role verification's two buttons for one person and role: Approve, or Ask for documents. The admin-only route decides. */
export default function RoleDecision({ userId, role, name, roleLabel, asked }: { userId: string; role: string; name: string; roleLabel: string; asked: boolean }) {
  const router = useRouter();
  const busyRef = useRef(false);
  const [busy, setBusy] = useState<"" | "approve" | "documents">("");
  const [msg, setMsg] = useState("");

  async function decide(action: "approve" | "documents") {
    if (busyRef.current) return;
    busyRef.current = true; setBusy(action); setMsg("");
    try {
      const res = await fetch("/api/admin/role-verification", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ userId, role, action }) });
      const data = await res.json().catch(() => ({}));
      if (data.success) { setMsg(String(data.message ?? "Saved.")); router.refresh(); return; }
      setMsg(typeof data.message === "string" && data.message ? data.message : "We could not save the decision. Please try again.");
    } catch {
      setMsg("We could not reach the server. Please try again.");
    } finally {
      busyRef.current = false; setBusy("");
    }
  }

  return (
    <div style={{ display: "flex", flexWrap: "wrap", gap: 8, alignItems: "center" }}>
      <button type="button" className="btn primary" disabled={!!busy} onClick={() => decide("approve")} aria-label={`Approve ${name} as ${roleLabel}`}>{busy === "approve" ? "Saving..." : "Approve"}</button>{" "}
      <button type="button" className="btn" disabled={!!busy || asked} onClick={() => decide("documents")} aria-label={`Ask ${name} for documents`}>{asked ? "Documents asked" : busy === "documents" ? "Saving..." : "Ask for documents"}</button>
      {msg && <p className="adm-sub" role="status">{msg}</p>}
    </div>
  );
}
