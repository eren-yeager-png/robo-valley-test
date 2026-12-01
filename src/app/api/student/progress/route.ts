// A student ticks or unticks one step of a project on their Projects page. Only for a signed-in STUDENT (role read from the database);
// only their own progress row is written (the user id comes from the session, never from the body); only a step of a project they
// can see on that page. Anything else is a plain 404, so trying step ids reveals nothing.
import { pool } from "../../../../lib/db";
import { json, readJson } from "../../../../lib/http";
import { loadAccount } from "../../../../lib/dashboardData";
import { studentApi } from "../../../../lib/student/access";
import { setStepDone, studentRefOf } from "../../../../lib/student/records";
import { sampleDataVisible } from "../../../../lib/student/sample";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

export async function POST(req: Request) {
  const g = await studentApi(req, { write: true });
  if ("res" in g) return g.res;
  const parsed = await readJson(req, 1024);
  if ("error" in parsed) return parsed.error;
  const b = parsed.body as Record<string, unknown> | null;
  const keys = b && typeof b === "object" && !Array.isArray(b) ? Object.keys(b) : [];
  const stepId = b?.stepId;
  if (!b || keys.some((k) => k !== "stepId" && k !== "done") || typeof b.done !== "boolean" || typeof stepId !== "number" || !Number.isSafeInteger(stepId) || stepId <= 0 || stepId > 2_147_483_647) {
    return json({ success: false, error: "BAD_REQUEST", message: "Invalid request." }, 400);
  }
  try {
    const acct = await loadAccount(String(g.userId));
    if (!acct.ok) return json({ success: false, error: "UNAUTHENTICATED", message: "Please sign in." }, 401);
    const r = await setStepDone(pool as never, studentRefOf(g.userId, acct.account.profile), stepId, b.done, { showSamples: sampleDataVisible() });
    if (!r.ok) return json({ success: false, error: "NOT_FOUND", message: "That step isn't on your Projects page." }, 404);
    return json({ success: true, projectId: r.projectId, done: r.done, total: r.total, percent: r.percent, status: r.status });
  } catch (e) {
    const missing = ["42P01", "42703"].includes((e as { code?: string })?.code ?? "");
    console.error(missing ? "student progress: not set up (migration 034, docs/migrations.md)" : "student progress: the step could not be saved");
    return json({ success: false, error: "SERVER_ERROR", message: "Your progress couldn't be saved. Please try again." }, missing ? 503 : 500);
  }
}
