import type { Metadata } from "next";
import { pool } from "../../../lib/db";
import { requireAdminPage } from "../../../lib/adminPage";
import { verificationQueue } from "../../../lib/portals/access";
import RoleApprove from "../_components/RoleApprove";
import { DataTable, Notice, PageHeader, StatCard, when } from "../_components/ui";

export const metadata: Metadata = { title: "Role verification | RoboValley admin", robots: { index: false, follow: false } };
export const dynamic = "force-dynamic";

// Added for the role portals (nothing else in the admin changed). Administrators only. The sensitive roles (Teacher, School
// administrator, Management official, Mentor, Trainer, CSR sponsor, College / industry partner) wait here until an administrator
// approves them; until then the person sees the limited "Your account is being checked" portal, with no student or school data.
export default async function RoleVerificationPage() {
  const admin = await requireAdminPage();
  if (admin.mustChangePassword) return null;
  let q;
  try {
    q = await verificationQueue(pool as never);
  } catch {
    console.error("admin role verification: could not read the queue");
    return (<><PageHeader title="Role verification" /><Notice kind="error" title="The queue could not be loaded">The database did not answer. Nothing was changed. Please try again.</Notice></>);
  }
  return (
    <>
      <PageHeader title="Role verification" lead="Check sensitive roles before they can see student or school data. Approving opens the person's full portal; every approval is recorded in the Audit Log." />
      {!q.ready && <Notice kind="setup" title="Not set up yet">Role verification isn&apos;t set up yet. Contact your developer.</Notice>}
      <div className="adm-grid">
        <StatCard label="Waiting" value={q.ready ? q.rows.length : null} />
      </div>
      <DataTable caption="Roles waiting for verification" head={["Name", "Role", "Email", "Joined", ""]}
        empty="Nothing waiting. New sign-ups for sensitive roles appear here."
        rows={q.rows.map((r) => (
          <tr key={r.userId}>
            <td className="cell-wrap">{r.name}</td>
            <td>{r.roleLabel}</td>
            <td className="cell-wrap">{r.email}</td>
            <td>{when(r.since)}</td>
            <td><RoleApprove userId={r.userId} name={r.name} roleLabel={r.roleLabel} /></td>
          </tr>
        ))} />
    </>
  );
}
