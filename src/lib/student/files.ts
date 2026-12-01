// The Student Dashboard's downloads. Each lookup takes the id from the URL AND the signed-in student's id from the session, and finds
// the file only when that student owns the row: someone else's id, an unknown id and a hidden sample all answer the same "nothing"
// (the route says 404), so trying ids reveals nothing. Files are sent in their original format; a sample (demo) row has no file and
// downloads a generated PDF marked "SAMPLE – NOT A VALID CERTIFICATE" (samplePdf.ts).
import type { Db } from "./records";
import { samplePdf } from "./samplePdf";

export type Download = { fileName: string; mime: string; data: Buffer };
const asBuffer = (v: unknown): Buffer => (Buffer.isBuffer(v) ? v : v instanceof Uint8Array ? Buffer.from(v) : Buffer.alloc(0));
const safeBase = (s: string) => s.replace(/[^\w.\- ]+/g, "_").replace(/\s+/g, " ").trim().slice(0, 80) || "file";
const longDate = (d: string) => (/^\d{4}-\d{2}-\d{2}$/.test(d) ? new Date(`${d}T00:00:00Z`).toLocaleDateString("en-IN", { timeZone: "UTC", day: "numeric", month: "long", year: "numeric" }) : d);
const isMissing = (e: unknown) => ["42P01", "42703"].includes((e as { code?: string })?.code ?? "");
async function one(db: Db, sql: string, params: unknown[]): Promise<any | undefined> {
  try { return (await db.query(sql, params)).rows[0]; } catch (e) { if (isMissing(e)) return undefined; throw e; }
}

/** A certificate of this student. `name` is the student's own name, printed on a sample certificate's PDF. */
export async function certificateDownload(db: Db, studentId: number, id: number, name: string, showSamples: boolean): Promise<Download | null> {
  const r = await one(db, "SELECT title, issuer, issued_on::text AS issued_on, is_demo, file_name, mime, data FROM certificates WHERE id = $1 AND user_id = $2", [id, studentId]);
  if (!r) return null;
  if (r.is_demo === true) {
    if (!showSamples) return null;
    return { fileName: `SAMPLE - ${safeBase(String(r.title))}.pdf`, mime: "application/pdf", data: samplePdf({ kind: "certificate", title: String(r.title), name, issuer: String(r.issuer), date: longDate(String(r.issued_on)) }) };
  }
  const data = asBuffer(r.data);
  return data.length ? { fileName: safeBase(String(r.file_name)), mime: String(r.mime), data } : null;
}

/** A portfolio item's file (a link-only item has no download). */
export async function portfolioDownload(db: Db, studentId: number, id: number, name: string, showSamples: boolean): Promise<Download | null> {
  const r = await one(db, "SELECT title, kind, link_url, is_demo, created_at, file_name, mime, data FROM portfolio_items WHERE id = $1 AND user_id = $2", [id, studentId]);
  if (!r) return null;
  if (r.is_demo === true) {
    if (!showSamples || r.link_url) return null;
    const date = new Date(r.created_at).toLocaleDateString("en-IN", { timeZone: "Asia/Kolkata", day: "numeric", month: "long", year: "numeric" });
    return { fileName: `SAMPLE - ${safeBase(String(r.title))}.pdf`, mime: "application/pdf", data: samplePdf({ kind: "document", title: String(r.title), name, issuer: "RoboValley", date }) };
  }
  const data = asBuffer(r.data);
  return data.length ? { fileName: safeBase(String(r.file_name)), mime: String(r.mime), data } : null;
}

/** The file attached to one of the student's own PUBLISHED ideas (the ones their portfolio lists), from the contribution workflow. */
export async function attachmentDownload(db: Db, studentId: number, contributionId: number, showSamples: boolean): Promise<Download | null> {
  const r = await one(db, `
    SELECT a.file_name, a.mime, a.data FROM cw_contribution_attachments a JOIN cw_contributions c ON c.id = a.contribution_id
     WHERE c.id = $1 AND c.user_id = $2 AND c.status = 'published' AND (NOT c.is_demo OR $3::boolean)`, [contributionId, studentId, showSamples]);
  if (!r) return null;
  const data = asBuffer(r.data);
  return data.length ? { fileName: safeBase(String(r.file_name)), mime: String(r.mime), data } : null;
}

/** The response for a download: its real type, never cached, never sniffed, never run as a page. */
export function downloadResponse(d: Download): Response {
  return new Response(new Uint8Array(d.data), {
    status: 200,
    headers: {
      "Content-Type": d.mime, "Content-Length": String(d.data.length),
      "Content-Disposition": `attachment; filename="${d.fileName.replace(/"/g, "")}"`,
      "Cache-Control": "no-store, private", "X-Content-Type-Options": "nosniff", "Content-Security-Policy": "default-src 'none'; sandbox",
    },
  });
}
