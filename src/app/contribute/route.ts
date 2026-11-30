// GET /contribute: every "contribute" button on the website and in the app links here, and this redirects by role, decided on the
// server (src/lib/contributeRedirect.ts and src/lib/contributeRouting.ts):
//   administrator -> Admin > Sector Forms (that sector, that field) | moderator -> Moderation (that sector)
//   member -> the website's contribute flow, unchanged | signed out -> sign in, then back here to be routed by role.
// Nothing is written and nothing is cached (the answer depends on who is signed in). A database problem never blocks a member: the
// role lookup then counts as "member", and the form's own check still stops a reviewer (its "reviewers do not send contributions"
// message is the fallback).
import { getCurrentUser } from "../../lib/currentUser";
import { pool } from "../../lib/db";
import { contributeRedirect } from "../../lib/contributeRedirect";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

export async function GET(req: Request) {
  const { location } = await contributeRedirect(req.url, pool as never, await getCurrentUser());
  return new Response(null, { status: 303, headers: { Location: location, "Cache-Control": "no-store, max-age=0", Vary: "Cookie" } });
}
