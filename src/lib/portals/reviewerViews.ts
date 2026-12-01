// The Moderator portal's added pages (role portals, phase 5): the reviewer's OWN replies and internal notes, and their OWN work log.
// Read only, from where each action is already stored: contribution_replies and contribution_notes (019), the contribution_work_log
// view (019: decisions, replies, notes and first opens on current-form items) and audit_log (030: actions on new-workflow ideas).
// A database without one of them shows the rest and says what is not set up (ready = false), never an error.
type Db = { query: (sql: string, params?: unknown[]) => Promise<{ rows: any[] }> };
const missing = (e: unknown) => ["42P01", "42703"].includes((e as { code?: string } | null)?.code ?? "");
const iso = (d: unknown) => new Date(d as string).toISOString();

export type ReplyRow = { at: string; kind: "Reply" | "Internal note"; itemId: string; title: string; text: string };
export type WorkRow = { at: string; action: string; item: string; detail: string };
const ACTION_WORDS: Record<string, string> = {
  verify: "Verified", approve: "Approved", request_changes: "Asked for changes", reject: "Rejected", remove: "Removed", unpublish: "Unpublished",
  republish: "Published again", reply: "Replied", note: "Wrote a note", view: "Opened", send_request: "Sent a publishing request", edit: "Edited",
  decline: "Declined", reopen: "Reopened", publish: "Published",
};
const words = (a: string) => ACTION_WORDS[a] ?? a.replace(/_/g, " ");

export async function myRepliesAndNotes(db: Db, userId: number, limit = 100): Promise<{ ready: boolean; rows: ReplyRow[] }> {
  try {
    const { rows } = await db.query(
      `SELECT x.at, x.kind, x.contribution_id, c.title, x.text FROM (
         SELECT created_at AS at, 'Reply' AS kind, contribution_id, message AS text FROM contribution_replies WHERE author_id = $1
         UNION ALL
         SELECT created_at, 'Internal note', contribution_id, note FROM contribution_notes WHERE author_id = $1) x
       JOIN contributions c ON c.id = x.contribution_id
       ORDER BY x.at DESC LIMIT ${Math.max(1, Math.min(500, Math.floor(limit)))}`, [userId]);
    return { ready: true, rows: rows.map((r) => ({ at: iso(r.at), kind: r.kind, itemId: String(r.contribution_id), title: String(r.title ?? ""), text: String(r.text ?? "") })) };
  } catch (e) {
    if (!missing(e)) throw e;
    return { ready: false, rows: [] };
  }
}

export async function myWorkLog(db: Db, userId: number, limit = 100): Promise<{ ready: boolean; rows: WorkRow[] }> {
  const rows: WorkRow[] = [];
  let ready = true;
  try {
    const { rows: w } = await db.query(
      `SELECT w.at, w.action, w.contribution_id, c.title, w.detail FROM contribution_work_log w JOIN contributions c ON c.id = w.contribution_id
        WHERE w.actor_id = $1 ORDER BY w.at DESC LIMIT 200`, [userId]);
    for (const r of w) rows.push({ at: iso(r.at), action: words(String(r.action)), item: `C-${r.contribution_id} · ${r.title ?? ""}`, detail: r.action === "view" ? "" : String(r.detail ?? "") });
  } catch (e) { if (!missing(e)) throw e; ready = false; }
  try {
    const { rows: a } = await db.query(
      `SELECT at, action, target_type, target_id, meta FROM audit_log WHERE actor_id = $1 ORDER BY at DESC, id DESC LIMIT 200`, [userId]);
    for (const r of a) {
      const code = r.meta?.code ?? (r.target_type === "idea" && r.target_id ? `RV-${r.target_id}` : r.target_id ? `#${r.target_id}` : "");
      rows.push({ at: iso(r.at), action: words(String(r.action)), item: String(code), detail: String(r.meta?.reason ?? r.meta?.note ?? "") });
    }
  } catch (e) { if (!missing(e)) throw e; ready = false; }
  rows.sort((x, y) => y.at.localeCompare(x.at));
  return { ready, rows: rows.slice(0, Math.max(1, Math.min(500, Math.floor(limit)))) };
}
