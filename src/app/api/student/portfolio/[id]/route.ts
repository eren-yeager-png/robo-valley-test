// Download a file from the signed-in student's portfolio, in its original format. Students only; the item must be theirs (else 404).
import { pool } from "../../../../../lib/db";
import { json } from "../../../../../lib/http";
import { recordId, studentApi } from "../../../../../lib/student/access";
import { downloadResponse, portfolioDownload } from "../../../../../lib/student/files";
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
    const d = await portfolioDownload(pool as never, g.userId, id, g.user.fullName, sampleDataVisible());
    return d ? downloadResponse(d) : NOT_FOUND();
  } catch {
    console.error("student download: a portfolio file could not be read");
    return json({ success: false, error: "SERVER_ERROR", message: "The file couldn't be downloaded. Please try again." }, 500);
  }
}
