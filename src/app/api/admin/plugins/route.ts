// Contribution Portal, Phase C, administrators only: the Plugins page's list (every plugin with its sectors, fields and numbers).
import { requireAdmin } from "../../../../lib/admin";
import { pool } from "../../../../lib/db";
import { json } from "../../../../lib/http";
import { listPlugins } from "../../../../lib/pluginRegistry";
import { notSetUpMessage } from "../../../../lib/schemaGap";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

export async function GET(req: Request) {
  const auth = await requireAdmin(req);
  if (auth.response) return auth.response;
  if (auth.admin.mustChangePassword) return json({ success: false, error: "PASSWORD_CHANGE_REQUIRED", message: "Please choose your own password first." }, 403);
  try {
    const plugins = await listPlugins(pool as never);
    if (plugins === null) return json({ success: false, error: "NOT_SET_UP", message: await notSetUpMessage(pool as never, "Plugins are", "Plugins are not set up on this database yet (migrations 030 and 031 are needed).") }, 503);
    return json({ success: true, plugins, syncConfigured: (process.env.RV_PLUGIN_SYNC_SECRET ?? "").length >= 32 });
  } catch {
    console.error("plugins list failed: server error");
    return json({ success: false, error: "SERVER_ERROR", message: "The plugins could not be loaded. Please try again." }, 500);
  }
}
