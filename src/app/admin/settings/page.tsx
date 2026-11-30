import type { Metadata } from "next";
import { requireAdminPage } from "../../../lib/adminPage";
import { RETENTION_DAYS } from "../../../lib/loginEvents";
import { REMEMBER_TTL_SECONDS, SESSION_TTL_SECONDS } from "../../../lib/session";
import ChangePasswordForm from "../dashboard/ChangePasswordForm";
import { PageHeader } from "../_components/ui";

export const metadata: Metadata = { title: "Settings | RoboValley admin", robots: { index: false, follow: false } };

export default async function SettingsPage() {
  const admin = await requireAdminPage();
  if (admin.mustChangePassword) return null;

  return (
    <>
      {/* No developer migration block here: while the database lacks a migration, every admin page (this one too) shows the plain
          banner "Some features aren't set up yet, contact your developer." (layout.tsx). The developer's steps: docs/migrations.md. */}
      <PageHeader title="Settings" lead="Your administrator profile and how this site handles data." />

      <section id="profile" aria-labelledby="profile-h">
        <h2 id="profile-h" style={{ fontSize: "1.15rem", margin: "0 0 12px" }}>My profile</h2>
        <div className="adm-grid two">
          <div className="adm-card">
            <h3>Account</h3>
            <dl style={{ margin: 0, display: "grid", gridTemplateColumns: "auto 1fr", gap: "6px 14px" }}>
              <dt className="muted">Name</dt><dd style={{ margin: 0 }}>{admin.fullName}</dd>
              <dt className="muted">Email</dt><dd style={{ margin: 0, overflowWrap: "anywhere" }}>{admin.email}</dd>
              <dt className="muted">Role</dt><dd style={{ margin: 0 }}>Administrator</dd>
              <dt className="muted">Sign-in lasts</dt><dd style={{ margin: 0 }}>{SESSION_TTL_SECONDS / 3600} hours, or {REMEMBER_TTL_SECONDS / 86400} days with &ldquo;Remember me&rdquo;</dd>
            </dl>
          </div>
          <ChangePasswordForm voluntary />
        </div>
      </section>


      <section style={{ marginTop: 24 }}>
        <div className="adm-card">
          <h3>Data handling</h3>
          <ul style={{ margin: 0, paddingLeft: 18 }}>
            <li>Login events are deleted automatically after {RETENTION_DAYS} days.</li>
            <li>They never contain passwords, one-time codes or IP addresses.</li>
            <li>Uploaded files up to 4 MB: xlsx, csv, pdf, docx, png, jpg, txt.</li>
            <li>One live dataset per category; uploading to one category never changes another.</li>
          </ul>
        </div>
      </section>
    </>
  );
}
