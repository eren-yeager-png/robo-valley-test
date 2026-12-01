import type { Metadata } from "next";
import { requireReviewerPage } from "../../../../../lib/reviewerPage";
import CwMount from "../../../../_cw/CwMount";
import { PageHeader } from "../../../../admin/_components/ui";
import "../../../../../../public/cw/contribution-workflow.css";
import "../../../../../../public/cw/portal.css";

export const metadata: Metadata = { title: "Community Ideas | RoboValley", robots: { index: false, follow: false } };
export const dynamic = "force-dynamic";

// Added to the Moderator portal (role portals, phase 5): the public Community Ideas page as visitors see it right now, read only (the
// SAME screen the website runs, public/cw/js/site.js). Publishing stays with administrators (Publish Requests).
export default async function ReviewerIdeasPage() {
  const me = await requireReviewerPage();
  if (me.mustChangePassword) return null;
  return (
    <div className="rv-pp">
      <PageHeader title="Community Ideas" lead="Published ideas, exactly as the public sees them on the website. Read only." />
      <CwMount screen="site" options={{}} />
    </div>
  );
}
