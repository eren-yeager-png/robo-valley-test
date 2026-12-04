import type { Metadata } from "next";
import { Fragment } from "react";
import { pool } from "../../../lib/db";
import { requireAdminPage } from "../../../lib/adminPage";
import { listUsers, usersByRole } from "../../../lib/adminStats";
import { ROLE_CODES } from "../../../lib/roles";
import { moderatorFlags, recentModeratorChanges, type ModeratorChangeRow } from "../../../lib/moderators";
import ModeratorToggle from "../_components/ModeratorToggle";
import ModeratorSectors from "../_components/ModeratorSectors";
import { moderatorSectorMap } from "../../../lib/reviewerSectors";
import { DataTable, Notice, PageHeader, Pager, StatCard, when } from "../_components/ui";
import { verificationOf } from "../../../lib/portals/access";

export const metadata: Metadata = { title: "Users & Roles | RoboValley admin", robots: { index: false, follow: false } };

type SP = { page?: string; q?: string; role?: string };

// Read-only. No passwords, tokens, phone numbers or other private details are ever selected.
export default async function UsersPage({ searchParams }: { searchParams?: Promise<SP> } = {}) {
  const admin = await requireAdminPage();
  if (admin.mustChangePassword) return null;
  const sp = (await searchParams) ?? {};
  const q = typeof sp.q === "string" ? sp.q.slice(0, 100) : "";
  const role = typeof sp.role === "string" && (ROLE_CODES.includes(sp.role) || sp.role === "admin") ? sp.role : "";
  const page = /^\d{1,6}$/.test(sp.page ?? "") ? Number(sp.page) : 1;

  let result, roles;
  let mods: { ready: boolean; flags: Map<string, boolean> } = { ready: false, flags: new Map() };
  let changes: ModeratorChangeRow[] = [];
  // Contribution Portal (migration 030): the sectors each moderator reviews; without 030 there is no per-sector control
  let perSector: { ready: boolean; map: Map<string, { slug: string; name: string }[]> } = { ready: false, map: new Map() };
  let sectorChoices: { slug: string; name: string }[] = [];
  let verified: { ready: boolean; map: Map<string, "verified" | "pending" | ""> } = { ready: false, map: new Map() };
  try {
    [result, roles] = await Promise.all([listUsers(pool, { page, q, role }), usersByRole(pool)]);
    // Moderator flags are optional: without migration 015 the page works as before, with no moderator column.
    mods = await moderatorFlags(pool, result.rows.map((u) => u.id));
    verified = await verificationOf(pool as never, result.rows.map((u) => ({ id: u.id, role: u.role }))).catch(() => verified); // Role verification (035)
    if (mods.ready) changes = await recentModeratorChanges(pool, 10);
    if (mods.ready) {
      perSector = await moderatorSectorMap(pool as never);
      if (perSector.ready) sectorChoices = (await pool.query("SELECT slug, name FROM sectors WHERE NOT is_demo ORDER BY sort_order, name")).rows.map((r) => ({ slug: String(r.slug), name: String(r.name) }));
    }
  } catch {
    console.error("admin users: could not read the data");
    return (<><PageHeader title="Users & Roles" /><Notice kind="error" title="Users could not be loaded">The database did not answer. Please try again.</Notice></>);
  }
  const params: Record<string, string> = {};
  if (q) params.q = q;
  if (role) params.role = role;

  return (
    <>
      <PageHeader title="Users & Roles" lead={(mods.ready ? "Everyone who has registered. Administrators can make someone a moderator or remove the flag; each change is recorded." : "Everyone who has registered. This list is read-only.") + " \"View as\" shows what a person sees, read-only."} />
      <div className="adm-grid">
        <StatCard label="Matching accounts" value={result.total} />
        {roles.slice(0, 3).map((r) => <StatCard key={r.role} label={r.label} value={r.count} />)}
      </div>
      <form className="adm-filters" method="get" action="/admin/users">
        <label>Search name or email<input name="q" defaultValue={q} maxLength={100} /></label>
        <label>Role
          <select name="role" defaultValue={role}>
            <option value="">All roles</option>
            {roles.map((r) => <option key={r.role} value={r.role}>{r.label}</option>)}
          </select>
        </label>
        <button className="btn primary" type="submit">Filter</button>
        {(q || role) && <a className="btn" href="/admin/users">Clear</a>}
      </form>
      <DataTable caption="Registered users" head={[...(mods.ready ? ["Name", "Moderator", "Email", "Role", "Joined", ""] : ["Name", "Email", "Role", "Joined", ""]), "Verification"]} empty="No accounts match."
        rows={result.rows.map((u) => (
          <tr key={u.id} className="adm-urow"><td className="cell-wrap adm-uname">{u.name}</td>
          {mods.ready && (
            <td className="col-moderator">
              <ModeratorToggle userId={u.id} name={u.name} moderator={mods.flags.get(u.id) === true} self={u.id === admin.id}
                status={<span className={"adm-pill" + (mods.flags.get(u.id) ? "" : " mute")}>{mods.flags.get(u.id) ? "Yes" : "No"}</span>} />
              {perSector.ready && mods.flags.get(u.id) === true && u.role !== "admin" && (
                <ModeratorSectors userId={u.id} name={u.name} sectors={sectorChoices} current={perSector.map.get(u.id) ?? []} />
              )}
            </td>
          )}<td className="cell-wrap adm-uemail"><EmailText email={u.email} /></td><td className="adm-urole"><span className={"adm-pill" + (u.role === "admin" ? " warn" : "")}><RoleText label={u.roleLabel} /></span></td><JoinedCell iso={u.joined} /><td className="adm-uview"><a className="btn" href={`/admin/users/${u.id}/view`} aria-label={`View as ${u.name}`}>View as</a></td>
          <VerificationCell state={verified.map.get(u.id) ?? ""} /></tr>
        ))} />
      {mods.ready && changes.length > 0 && (
        <section aria-labelledby="mod-changes">
          <h2 id="mod-changes">Recent moderator changes</h2>
          <DataTable caption="Recent moderator changes" head={["When", "Changed by", "Person", "Change"]}
            rows={changes.map((c, i) => (
              <tr key={i}><td>{when(c.when)}</td><td className="cell-wrap">{c.by}</td><td className="cell-wrap">{c.person}</td><td>{c.granted ? "Made a moderator" : "Moderator flag removed"}</td></tr>
            ))} />
        </section>
      )}
      <Pager base="/admin/users" page={result.page} pages={result.pages} params={params} />
    </>
  );
}

/** An email address that a narrow column breaks only at sensible points: after "@", ".", "-", "_" and "+", never inside a word such as
 *  "exam|ple". A <wbr> adds no character, so the address reads and copies exactly as it is (React escapes the text). A part longer
 *  than the whole column (rare) may still break inside, as a last resort, instead of leaving the table's box. */
function EmailText({ email }: { email: string }) {
  const parts = email.split(/(?<=[@._+-])/);
  return <>{parts.map((p, i) => <Fragment key={i}>{i > 0 && <wbr />}{p}</Fragment>)}</>;
}

/** A role's name that may wrap only at its spaces (so after " / " too), never inside a hyphenated word: "in-charge" stays whole
 *  instead of "in-" / "charge". Each hyphenated word sits in a no-wrap span; a span adds no character, so the role reads and copies
 *  exactly as it is. */
function RoleText({ label }: { label: string }) {
  // "Teacher / lab in-charge" -> ["Teacher / lab ", "in-charge", ""]: the odd pieces are the hyphenated words
  const parts = label.split(/(?<=^|\s)(\S*-\S*)(?=\s|$)/);
  return <>{parts.map((p, i) => (i % 2 ? <span key={i} className="adm-nobr">{p}</span> : p && <Fragment key={i}>{p}</Fragment>))}</>;
}

/** "Joined" as two pieces, the date and the time ("2026-12-02" "07:17 UTC"), each kept on one line. With room (1366px) the cell
 *  stays on one line; when the table would not fit its card (1280px) only the time moves under the date (admin.css). */
function JoinedCell({ iso }: { iso: string | Date | null }) {
  const text = when(iso);
  const cut = text.indexOf(" ");
  if (cut < 0) return <td className="adm-ujoined">{text}</td>;
  return <td className="adm-joined"><span>{text.slice(0, cut)}</span> <span>{text.slice(cut + 1)}</span></td>;
}

/** Added for Role verification (one extra column at the end; the columns before it are unchanged): "Verified" or "Pending" for the
 *  roles an administrator checks, "—" for every other role (and for administrators and moderator accounts). */
function VerificationCell({ state }: { state: "verified" | "pending" | "" }) {
  if (!state) return <td className="adm-uverif none">—</td>;
  return <td className="adm-uverif"><span className={"adm-pill" + (state === "verified" ? "" : " warn")}>{state === "verified" ? "Verified" : "Pending"}</span></td>;
}
