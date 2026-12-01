import type { Metadata } from "next";
import { pool } from "../../../../../lib/db";
import { requireReviewerPage } from "../../../../../lib/reviewerPage";
import { myWorkLog } from "../../../../../lib/portals/reviewerViews";
import { DataTable, Notice, PageHeader, when } from "../../../../admin/_components/ui";

export const metadata: Metadata = { title: "Work log | RoboValley", robots: { index: false, follow: false } };
export const dynamic = "force-dynamic";

// Added to the Moderator portal (role portals, phase 5): what you reviewed, newest first (decisions, replies, notes and first opens on
// current-form contributions; actions on new-workflow ideas). Only your own actions.
export default async function ReviewerWorkLogPage() {
  const me = await requireReviewerPage();
  if (me.mustChangePassword) return null;
  let r;
  try { r = await myWorkLog(pool as never, me.userId); } catch {
    console.error("reviewer work log: could not read the data");
    return (<><PageHeader title="Work log" /><Notice kind="error" title="Could not be loaded">The database did not answer. Please try again.</Notice></>);
  }
  return (
    <>
      <PageHeader title="Work log" lead="What you reviewed. Only your own actions." />
      {!r.ready && <Notice kind="setup" title="Partly set up">Some of the log isn&apos;t set up yet, so older or newer actions may be missing. Contact your developer.</Notice>}
      <DataTable caption="Your work log" head={["When", "Action", "Item", "Details"]} empty="Nothing recorded yet."
        rows={r.rows.map((x, i) => <tr key={i}><td>{when(x.at)}</td><td>{x.action}</td><td className="cell-wrap">{x.item}</td><td className="cell-wrap">{x.detail || "—"}</td></tr>)} />
    </>
  );
}
