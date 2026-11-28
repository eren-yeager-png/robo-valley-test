import type { Metadata } from "next";
import { requireAdminPage } from "../../../lib/adminPage";
import CwMount from "../../_cw/CwMount";
import "../../_cw/cw-portal.css"; // its Uninstall dialog is styled there
import "../../../../public/cw/portal.css";

export const metadata: Metadata = { title: "Plugins | RoboValley admin", robots: { index: false, follow: false } };
export const dynamic = "force-dynamic";

// Admin only (Contribution Portal, Phase C). Plugins: the WordPress plugins that add fields to sectors, with their version, description,
// the sectors they touch, the fields they added, an Enabled switch, Details and Uninstall (its fields are archived; contributions are
// kept). The screen is public/cw/js/plugins-admin.js (the same file the demo runs); its data comes from /api/admin/plugins, checked on
// the server.
export default async function PluginsPage() {
  const admin = await requireAdminPage();
  if (admin.mustChangePassword) return null;
  return <CwMount screen="plugins" options={{ sectorFormsPath: "/admin/sector-forms" }} />;
}
