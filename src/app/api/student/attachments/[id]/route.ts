// Download the file attached to one of the signed-in student's own published ideas (listed under Documents in their portfolio).
// Students only; the idea must be theirs and published (else 404). Read from the contribution workflow's tables, never changed.
import { pool } from "../../../../../lib/db";
import { json } from "../../../../../lib/http";
import { recordId, studentApi } from "../../../../../lib/student/access";
import { attachmentDownload, downloadResponse } from "../../../../../lib/student/files";
import { sampleDataVisible } from "../../../../../lib/student/sample";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";
const NOT_FOUND = () => json({ success: false, error: "NOT_FOUND", message: "There is no such file." }, 404);

export async function GET(req: Request, ctx: { params: Promise<{ id: string }> }) {
  const g = await studentApi(req);
  if ("res" in g) return g.res;
  const id = recordId((await ctx.params).id);
  if (id === null) return NOT_FOUND();
  try {
    const d = await attachmentDownload(pool as never, g.userId, id, sampleDataVisible());
    return d ? downloadResponse(d) : NOT_FOUND();
  } catch {
    console.error("student download: an attachment could not be read");
    return json({ success: false, error: "SERVER_ERROR", message: "The file couldn't be downloaded. Please try again." }, 500);
  }
}
