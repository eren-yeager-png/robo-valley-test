// The admin Plugins page is gone (the Plugins module was removed). An old bookmark or link lands on the Overview, never on a 404.
// (There is no page at /admin itself: the Overview is /admin/dashboard.)
import { NextResponse } from "next/server";

export function GET(req: Request) {
  return NextResponse.redirect(new URL("/admin/dashboard", req.url), 308);
}
