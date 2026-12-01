import { NextResponse } from "next/server";
import { pool } from "../../../../lib/db";
import { json, sameOrigin } from "../../../../lib/http";
import { createSessionToken, destinationFor, SESSION_COOKIE, sessionCookieOptions } from "../../../../lib/session";
import { reviewerLanding } from "../../../../lib/reviewerHome";
import { DEMO_DOMAIN, demoPickerOn } from "../../../../lib/portals/access";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

// DEMO ONLY: the demo account picker's "sign in as". It does not exist anywhere else: 404 unless demoPickerOn() (DEMO_MODE=1 on a
// development server or a Vercel preview, never Vercel Production, never a production build). It signs in ONLY an account whose
// e-mail is at the reserved demo domain (made by the demo seeds), and only from this app's own pages. The real sign-in (email and
// password / OTP) is not touched.
export async function POST(req: Request) {
  if (!demoPickerOn()) return new NextResponse("Not found", { status: 404 });
  if (!sameOrigin(req)) return json({ success: false, error: "FORBIDDEN", message: "Request blocked." }, 403);
  const form = await req.formData().catch(() => null);
  const id = String(form?.get("id") ?? "");
  if (!/^\d{1,18}$/.test(id)) return json({ success: false, error: "NOT_FOUND", message: "No such demo account." }, 404);
  const u = (await pool.query("SELECT id, email, role FROM users WHERE id = $1", [id])).rows[0];
  if (!u || !String(u.email).toLowerCase().endsWith("@" + DEMO_DOMAIN)) return json({ success: false, error: "NOT_FOUND", message: "No such demo account." }, 404);
  const landing = (await reviewerLanding(pool as never, Number(u.id), String(u.role))) ?? destinationFor(String(u.role));
  const to = /^\/(?!\/)/.test(landing) ? new URL(landing, req.url) : landing.startsWith("http") ? new URL(landing) : new URL("/dashboard", req.url);
  const { token } = createSessionToken({ id: String(u.id), role: String(u.role) }, false);
  const res = NextResponse.redirect(to, 303);
  res.cookies.set(SESSION_COOKIE, token, sessionCookieOptions(undefined));
  return res;
}
