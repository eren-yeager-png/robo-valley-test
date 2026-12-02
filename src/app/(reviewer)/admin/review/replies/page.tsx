import type { Metadata } from "next";
import { pool } from "../../../../../lib/db";
import { requireReviewerPage } from "../../../../../lib/reviewerPage";
import { myRepliesAndNotes } from "../../../../../lib/portals/reviewerViews";
import { DataTable, Notice, PageHeader, when } from "../../../../admin/_components/ui";

export const metadata: Metadata = { title: "Replies & notes | RoboValley", robots: { index: false, follow: false } };
export const dynamic = "force-dynamic";

// Added to the Moderator portal (role portals, phase 5): the replies you sent to contributors and the internal notes you wrote, newest
// first. Only your own. Each opens the contribution in Moderation, where replies and notes are written.
export default async function ReviewerRepliesPage() {
  const me = await requireReviewerPage();
  if (me.mustChangePassword) return null;
  let r;
  try { r = await myRepliesAndNotes(pool as never, me.userId); } catch {
    console.error("reviewer replies: could not read the data");
    return (<><PageHeader title="Replies & notes" /><Notice kind="error" title="Could not be loaded">The database did not answer. Please try again.</Notice></>);
  }
  return (
    <>
      <PageHeader title="Replies & notes" lead="Replies you sent to contributors and the internal notes you wrote. Only yours." />
      {!r.ready && <Notice kind="setup" title="Not set up yet">Replies and notes aren&apos;t set up yet. Contact your developer.</Notice>}
      <DataTable caption="Your replies and notes" head={["When", "Kind", "Contribution", "Text"]} empty="You haven't written any replies or notes yet."
        rows={r.rows.map((x, i) => (
          <tr key={i}><td>{when(x.at)}</td><td><span className={"adm-pill" + (x.kind === "Reply" ? "" : " mute")}>{x.kind}</span></td>
            <td className="cell-wrap"><a href={`/admin/moderation/${x.itemId}`}>C-{x.itemId} · {x.title}</a></td><td className="cell-wrap">{x.text}</td></tr>
        ))} />
    </>
  );
}
