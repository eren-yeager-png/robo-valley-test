// Contribution Portal, Phase C: Admin > Plugins (/admin/plugins and the demo). Single column inside the admin page: the header, then one
// panel with every WordPress plugin that adds fields to sectors: Plugin name + version | Description | Sectors affected | Fields added |
// Enabled (a switch) | Details (a side drawer: each field, its sector, what it went through and how many contributions use it) and
// Uninstall (a confirmation that says contributions are kept). Empty: "No plugins installed."
// Disabling hides the plugin's fields from members (contributions keep them; Moderators and Admins still see them); uninstalling here
// archives them; the switch brings them back. WordPress's own deactivate / delete of the plugin do the same through the plugin's sync,
// but the website never switches back on what an Admin switched off here (the switch is the Admin's; a line under it says when
// WordPress keeps the fields off). A plugin can never publish or moderate: the server checks every change (administrators only) and
// writes the Audit Log.
import { esc } from "./utils.js";
import { askConfirm } from "./dialog.js";
import { emptyHtml, fmtSent, noticeHtml, openDrawer, pageHeader, panelHtml, slugHtml, tableHtml, toast } from "./portal-ui.js";
import { plural } from "./sector-grid.js";
import { PortalRest } from "./portal-api.js";

export const TITLE = "Plugins";
export const DESC = "WordPress plugins that add fields to sectors. Disable hides their fields from members; contributions always keep them.";
export const EMPTY = "No plugins installed.";
const STATE = { created: "Created", skipped: "Skipped", hidden: "Hidden (plugin disabled)", archived: "Archived (plugin uninstalled)" };
const SITE = { inactive: "Deactivated in WordPress: its fields stay hidden until it is activated there.", deleted: "Deleted in WordPress: its fields stay archived until it is installed there again." };
const WP_LABEL = { active: "Active", inactive: "Deactivated", deleted: "Deleted" };
const ADMIN_LABEL = { on: "On", disabled: "Disabled by an Admin", uninstalled: "Uninstalled by an Admin" };
/** The switch is the Admin's choice (adminState); an older answer without it: enabled. */
const adminOn = (p) => (p.adminState ? p.adminState === "on" : Boolean(p.enabled));
const adminGone = (p) => (p.adminState ? p.adminState === "uninstalled" : Boolean(p.uninstalledAt));

export async function mount(el, opts = {}) {
  const adapter = opts.adapter || new PortalRest(opts.base || "");
  const formsPath = opts.sectorFormsPath || "/admin/sector-forms";
  const st = { data: null };
  el.classList.add("rv-cw-root", "rv-pp");

  async function load() {
    try { st.data = await adapter.plugins(); return true; } catch (e) {
      el.innerHTML = pageHeader({ title: TITLE, desc: DESC, id: "rv-pl-h" }) + noticeHtml("err", esc(e && e.status === 503 ? (e.error === "NOT_SET_UP" && e.message ? e.message : "Plugins are not set up yet. Contact your developer.") : (e && e.message) || "The plugins could not be loaded. Please try again.")); // NOT_SET_UP: the app's plain answer (the missing migrations are in its server log)
      return false;
    }
  }
  const list = () => (st.data && st.data.plugins) || [];
  const byKey = (k) => list().find((p) => p.key === k);
  const added = (p) => p.counts.created + p.counts.hidden + p.counts.archived;

  function row(p) {
    const on = adminOn(p), gone = adminGone(p);
    const label = on ? "Enabled" : gone ? "Uninstalled" : "Disabled";
    const extra = [p.counts.skipped ? `${p.counts.skipped} skipped` : "", p.counts.hidden ? `${p.counts.hidden} hidden` : "", p.counts.archived ? `${p.counts.archived} archived` : ""].filter(Boolean).join(" · ");
    const why = gone ? "Its fields are archived. Switch it on to bring them back." : on && SITE[p.wpState] ? SITE[p.wpState] : "";
    const sw = `<button type="button" class="rv-sf-switch${on ? " is-on" : ""}" role="switch" aria-checked="${on}" data-toggle="${esc(p.key)}" aria-label="${esc(`${p.name}: ${label}`)}"><span class="rv-sf-knob" aria-hidden="true"></span>${label}</button>${why ? `<span class="rv-pp-sub">${esc(why)}</span>` : ""}`;
    return `<tr data-plugin="${esc(p.key)}">
      <td class="rv-pp-col-title"><b>${esc(p.name)}</b><span class="rv-pp-sub">${p.version ? `Version ${esc(p.version)} · ` : ""}${slugHtml(p.key)}</span></td>
      <td class="rv-pl-desc">${esc(p.description || "—")}</td>
      <td>${p.sectors.length ? p.sectors.map((s) => esc(s.name)).join(", ") : '<span class="rv-pp-muted">—</span>'}</td>
      <td class="rv-pp-col-num">${added(p).toLocaleString("en-IN")}${extra ? `<span class="rv-pp-sub">${esc(extra)}</span>` : ""}</td>
      <td>${sw}</td>
      <td class="rv-pp-col-actions"><div class="rv-pp-rowact">
        <button type="button" class="btn small" data-details="${esc(p.key)}" aria-label="${esc(`Details of ${p.name}`)}">Details</button>
        <button type="button" class="btn small danger" data-uninstall="${esc(p.key)}"${gone ? " disabled" : ""} aria-label="${esc(`Uninstall ${p.name}`)}">Uninstall</button></div></td></tr>`;
  }

  function render() {
    const plugins = list();
    const body = plugins.length
      ? tableHtml({ caption: "Plugins that add fields", head: [["Plugin", "rv-pp-col-title"], ["Description"], ["Sectors affected"], ["Fields added", "rv-pp-col-num"], ["Enabled"], ["", "rv-pp-col-actions"]], rows: plugins.map(row) })
      : emptyHtml(EMPTY);
    el.innerHTML = `${pageHeader({ title: TITLE, desc: DESC, id: "rv-pl-h" })}
      ${st.data && st.data.syncConfigured === false ? noticeHtml("info", "The website's plugin sync is not configured on this server yet (RV_PLUGIN_SYNC_SECRET). Plugins appear here once WordPress sends them.") : ""}
      ${panelHtml({ heading: "Installed plugins", sub: "A plugin's fields appear in Sector Forms with the \"Added by plugin\" badge. They can be hidden or archived, never deleted. The website never switches back on a plugin you switch off here.", id: "rv-pl-panel-h", body: `${body}<div data-msg aria-live="polite"></div>` })}`;
    el.querySelectorAll("[data-toggle]").forEach((b) => b.addEventListener("click", () => toggle(b)));
    el.querySelectorAll("[data-details]").forEach((b) => b.addEventListener("click", () => details(byKey(b.getAttribute("data-details")))));
    el.querySelectorAll("[data-uninstall]").forEach((b) => b.addEventListener("click", () => uninstall(b)));
  }
  const say = (html) => { const m = el.querySelector("[data-msg]"); if (m) m.innerHTML = html; };
  async function refresh(focus) { if (await load()) { render(); const f = focus && el.querySelector(focus); if (f) f.focus(); } }

  async function toggle(btn) {
    const p = byKey(btn.getAttribute("data-toggle"));
    if (!p || btn.disabled) return;
    btn.disabled = true;
    const on = adminOn(p);
    try {
      const r = await adapter.changePlugin(p.key, { enabled: !on });
      toast(el, (r && r.message) || `${p.name} is now ${on ? "disabled" : "enabled"}.`);
      await refresh(`[data-toggle="${p.key}"]`);
    } catch (e) { btn.disabled = false; say(noticeHtml("err", esc((e && e.message) || "That did not work. Nothing was changed."))); }
  }
  async function uninstall(btn) {
    const p = byKey(btn.getAttribute("data-uninstall"));
    if (!p || btn.disabled) return;
    const n = p.counts.created + p.counts.hidden;
    const yes = await askConfirm({ title: `Uninstall ${p.name}?`, text: `Its ${plural(n, "field")} will be archived: members no longer see them, and every contribution is kept with its field. The website never brings it back; switch it on here to restore it. To remove the plugin itself, delete it in WordPress.`, confirmText: "Uninstall" });
    if (!yes) return;
    btn.disabled = true;
    try {
      const r = await adapter.changePlugin(p.key, { action: "uninstall" });
      toast(el, (r && r.message) || `${p.name} is uninstalled. Every contribution is kept.`);
      await refresh();
    } catch (e) { btn.disabled = false; say(noticeHtml("err", esc((e && e.message) || "That did not work. Nothing was changed."))); }
  }
  function details(p) {
    if (!p) return;
    const fields = tableHtml({ caption: `Fields of ${p.name}`, empty: "This plugin registered no fields.",
      head: [["Field", "rv-pp-col-title"], ["Sector"], ["State"], ["Contributions", "rv-pp-col-num"]],
      rows: p.fields.map((f) => `<tr><td class="rv-pp-col-title"><b>${esc(f.name)}</b>${slugHtml(f.slug)}${f.note ? `<span class="rv-pp-sub">${esc(f.note)}</span>` : ""}</td>
        <td><a href="${esc(`${formsPath}?sector=${encodeURIComponent(f.sector)}`)}">${esc(f.sectorName)}</a></td>
        <td>${esc(STATE[f.state] || f.state)}${f.status && f.state !== "skipped" ? `<span class="rv-pp-sub">Field: ${esc(f.status)}</span>` : ""}</td>
        <td class="rv-pp-col-num">${f.contributions.toLocaleString("en-IN")}</td></tr>`) });
    openDrawer({ title: p.name, doc: el.ownerDocument, host: el, wide: true,
      body: `<dl class="rv-pp-dl"><dt>Key</dt><dd>${slugHtml(p.key)}</dd><dt>Version</dt><dd>${esc(p.version || "—")}</dd>
        <dt>Status</dt><dd>${p.uninstalledAt ? `Uninstalled ${esc(fmtSent(p.uninstalledAt))}: its fields are archived` : p.enabled ? "Enabled: its fields are on for members" : "Disabled: its fields are hidden from members"}</dd>
        ${p.wpState ? `<dt>In WordPress</dt><dd>${esc(WP_LABEL[p.wpState] || p.wpState)}</dd>` : ""}${p.adminState ? `<dt>In the portal</dt><dd>${esc(ADMIN_LABEL[p.adminState] || p.adminState)}</dd>` : ""}
        <dt>Installed</dt><dd>${esc(fmtSent(p.installedAt))}</dd><dt>Last change</dt><dd>${esc(fmtSent(p.updatedAt))}</dd></dl>
        ${p.description ? `<p class="rv-pp-desc">${esc(p.description)}</p>` : ""}
        <p class="rv-pp-desc">A plugin can never publish, approve, reject or edit a contribution, change a role or skip moderation.</p>${fields}` });
  }

  if (await load()) render();
  return { refresh };
}
