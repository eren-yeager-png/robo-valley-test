import type { Metadata } from "next";
import { notFound, redirect } from "next/navigation";
import { isKnownSectionSlug, sectionOf } from "../../../lib/dashboardConfig";
import { getDashboardContext } from "../../../lib/dashboardContext";
import { loadAccount } from "../../../lib/dashboardData";
import { isStudentRole } from "../../../lib/student/access";
import { EmptyState, ErrorState, UnauthorizedState } from "../states";
import { studentSectionPage } from "../_student/pages";
import { portalPending } from "../_portals/pages";

export const metadata: Metadata = { title: "Dashboard | RoboValley" };

// Authorization: the section must belong to the role stored in the database for the signed-in
// user. The role is never read from the URL, query string or client storage, and hiding a link in
// the sidebar is not what protects a page: this check is.
export default async function SectionPage({ params }: { params: Promise<{ section: string }> }) {
  const { section: slug } = await params;
  const ctx = await getDashboardContext();
  if (ctx.status === "anonymous") redirect("/login");
  if (ctx.status === "unknown-role") return <UnauthorizedState title="Your account has no dashboard yet" body="Your account's role isn't recognised." action="signout" />;
  if (portalPending(ctx)) redirect("/dashboard"); // Role verification: a role not verified yet sees only its limited Home

  const section = sectionOf(ctx.user.role, slug);
  if (!section) {
    if (isKnownSectionSlug(slug)) return <UnauthorizedState />; // exists, but for another role
    notFound();
  }
  // A student's sections show their own records (src/app/dashboard/_student); the other roles keep the empty state below.
  if (isStudentRole(ctx.user.role)) {
    const res = await loadAccount(ctx.user.id);
    if (!res.ok) return <ErrorState body="We couldn't load this page. Please try again in a moment." />;
    try {
      return await studentSectionPage(section, res.account, ctx.dash);
    } catch {
      console.error(`dashboard: the student's ${section.slug} page could not be loaded`);
      return <ErrorState body="We couldn't load this page. Please try again in a moment." />;
    }
  }
  return (
    <>
      <header className="dhead">
        <span className="badge">{ctx.dash.label}</span>
        <h1>{section.label}</h1>
        <p className="muted">{section.description}</p>
      </header>
      <EmptyState section={section} />
    </>
  );
}
