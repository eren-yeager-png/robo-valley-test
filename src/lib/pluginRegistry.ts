// Contribution Portal, Phase C: the WordPress plugins that add fields to sectors, and what their fields go through.
//   * The RoboValley Contribution plugin (1.6.0) collects every registration on the website (rv_contribution_register_fields() and the
//     rv_contribution_plugin_fields filter) and sends the whole list to POST /api/plugins/sync, signed with a shared secret.
//   * A plugin has TWO states (migration 031), and its fields follow both:
//       wp_state     what the website reports: active (in its list), inactive (deactivated: missing from the list) or deleted (WordPress
//                    reported it deleted). Only the sync changes it.
//       admin_state  the Admin's choice on the Plugins page: on, disabled or uninstalled. Only an Admin changes it: the website never
//                    switches back on what an Admin switched off.
//     Its fields are Active when the plugin is active in WordPress AND on in the portal; archived when WordPress deleted it OR an Admin
//     uninstalled it; hidden otherwise. enabled / uninstalled_at (030) store that result (a database check keeps them in line).
//   * syncPlugins applies the website's list in ONE transaction:
//       a plugin seen for the first time is installed; its fields are created (source "plugin"). A field is never duplicated: when the
//       sector already has a field with that link code or name (an admin's, a member's or another plugin's), nothing is created, the
//       plugin's field is "skipped" and the Audit Log says why;
//       a plugin seen again: its version and description are updated (a new version may add fields; existing fields are never deleted
//       or overwritten: an Admin's renames, descriptions and statuses stay);
//       a plugin no longer in the list is inactive; one WordPress reported deleted is deleted; seen again, it is active.
//   * Fields move only when the result changes, and only a field that still has the status its plugin gave it: an Admin's own change
//     to a field in between stays. Every contribution keeps its field; Moderators and Admins still see hidden and archived fields.
//   * A plugin can NEVER publish, approve, reject or edit a contribution, change a role or skip moderation: this file only touches the
//     plugin registry and the plugins' own fields. Every change writes an Audit Log row (the actor is the plugin, or the Admin).
import { audit, type AuditRole } from "./portalAudit";
import { logDbError } from "./dbError";
import { cleanDescription, cleanRobotName, fieldDetails, insertPluginField, setFieldsStatus, slugFor } from "./sectorForms";

type Db = { query: (sql: string, params?: unknown[]) => Promise<{ rows: any[] }> };
type Pool = Db & { connect: () => Promise<Db & { release: () => void }> };
export type Fail = { ok: false; status: number; error: string; message: string };
const fail = (status: number, error: string, message: string): Fail => ({ ok: false, status, error, message });
const code = (e: unknown) => (e as { code?: string } | null)?.code ?? "";
const missing = (e: unknown) => ["42P01", "42703"].includes(code(e)) || (code(e) === "23514" && /plugin_fields_state_ck/.test(String((e as { constraint?: string })?.constraint ?? "")));
export const NOT_SET_UP = (): Fail => fail(503, "NOT_SET_UP", "Plugins are not set up on this database yet (migrations 030 and 031 are needed).");
const KEY = /^[a-z0-9]+([_-][a-z0-9]+)*$/;
const SLUG = /^[a-z0-9]+(-[a-z0-9]+)*$/;
export const LIMITS = { plugins: 50, fields: 100, name: 100, version: 30, description: 500 };

export type PluginFieldIn = { sector: string; slug: string; name: string; description: string };
export type PluginIn = { key: string; name: string; version: string; description: string; fields: PluginFieldIn[] };
export type Snapshot = { plugins: PluginIn[]; uninstalled: string[] };
type Actor = { id: number | null; name: string; role: AuditRole };
const PLUGIN_ACTOR: Actor = { id: null, name: "WordPress", role: "plugin" };

const text = (v: unknown, max: number) => (typeof v === "string" ? v.normalize("NFC").replace(/[\u0000-\u001F\u007F]/g, " ").replace(/\s+/g, " ").trim().slice(0, max) : "");

/** Reads the list the website sends. Every value is checked; anything malformed refuses the whole list (nothing is half applied). */
export function parseSnapshot(b: unknown): { snapshot: Snapshot } | { error: string } {
  if (!b || typeof b !== "object" || Array.isArray(b)) return { error: "Send { plugins: [...], uninstalled: [...] }." };
  const o = b as Record<string, unknown>;
  const list = o.plugins === undefined ? [] : o.plugins;
  if (!Array.isArray(list) || list.length > LIMITS.plugins) return { error: `plugins must be a list of up to ${LIMITS.plugins}.` };
  const plugins: PluginIn[] = [];
  for (const p of list) {
    if (!p || typeof p !== "object" || Array.isArray(p)) return { error: "Each plugin must be an object." };
    const q = p as Record<string, unknown>;
    const key = typeof q.key === "string" ? q.key.trim() : "";
    if (!KEY.test(key) || key.length > 60) return { error: "A plugin key uses lower-case letters, digits, - and _ (up to 60 characters)." };
    if (plugins.some((x) => x.key === key)) return { error: `The plugin "${key}" is listed twice.` };
    const name = text(q.name, LIMITS.name);
    if (!name || /[<>]/.test(name)) return { error: `The plugin "${key}" needs a name (no < or >).` };
    const version = text(q.version, LIMITS.version);
    if (version && !/^[0-9A-Za-z.+-]+$/.test(version)) return { error: `The version of "${key}" can use letters, digits, . + and -.` };
    const description = text(q.description, LIMITS.description).replace(/[<>]/g, "");
    const rawFields = q.fields === undefined ? [] : q.fields;
    if (!Array.isArray(rawFields) || rawFields.length > LIMITS.fields) return { error: `The fields of "${key}" must be a list of up to ${LIMITS.fields}.` };
    const fields: PluginFieldIn[] = [];
    for (const f of rawFields) {
      if (!f || typeof f !== "object" || Array.isArray(f)) return { error: `Each field of "${key}" must be an object.` };
      const g = f as Record<string, unknown>;
      const sector = typeof g.sector === "string" ? g.sector.trim() : "";
      if (!SLUG.test(sector) || sector.length > 60) return { error: `A field of "${key}" names no valid sector link code.` };
      const nm = cleanRobotName(g.name);
      if ("error" in nm) return { error: `A field of "${key}": ${nm.error}` };
      const slug = typeof g.slug === "string" && g.slug.trim() ? g.slug.trim() : slugFor(nm.name);
      if (!SLUG.test(slug) || slug.length > 60) return { error: `The field "${nm.name}" of "${key}" has no valid link code.` };
      if (fields.some((x) => x.sector === sector && x.slug === slug)) return { error: `The field "${slug}" of "${key}" is listed twice in "${sector}".` };
      const d = cleanDescription(g.description);
      if ("error" in d) return { error: `The field "${nm.name}" of "${key}": ${d.error}` };
      fields.push({ sector, slug, name: nm.name, description: d.description });
    }
    plugins.push({ key, name, version, description, fields });
  }
  const un = o.uninstalled === undefined ? [] : o.uninstalled;
  if (!Array.isArray(un) || un.length > LIMITS.plugins || un.some((k) => typeof k !== "string" || !KEY.test(k))) return { error: "uninstalled must be a list of plugin keys." };
  return { snapshot: { plugins, uninstalled: Array.from(new Set(un as string[])).filter((k) => !plugins.some((p) => p.key === k)) } };
}

const log = (c: Db, actor: Actor, action: string, targetId: number | null, meta: Record<string, unknown>) =>
  audit(c, { actorId: actor.id, actorName: actor.name, role: actor.role, action, targetType: "plugin", targetId, meta }, true);

export type Effective = "active" | "hidden" | "archived";
export type WpState = "active" | "inactive" | "deleted";
export type AdminState = "on" | "disabled" | "uninstalled";
/** What a plugin's fields do, from its two states (see the top of this file). */
export const effectiveOf = (wp: string, admin: string): Effective =>
  wp === "deleted" || admin === "uninstalled" ? "archived" : wp === "inactive" || admin === "disabled" ? "hidden" : "active";
const HOLD = { active: "created", hidden: "hidden", archived: "archived" } as const;
const plural = (n: number) => `${n} field${n === 1 ? "" : "s"}`;

/** Moves the plugin's fields to what its state asks. Only a field that still has the status the plugin gave it changes (an Admin's own
 *  change in between stays). The plugin "holds" the fields it changed (state hidden or archived); the rest follow it again (created).
 *  Answers how many fields changed. */
async function moveFields(c: Db, key: string, to: Effective): Promise<number> {
  const target = HOLD[to];
  const rows = (await c.query("SELECT field_id, state FROM plugin_fields WHERE plugin_key = $1 AND state IN ('created', 'hidden', 'archived') AND state <> $2 AND field_id IS NOT NULL", [key, target])).rows;
  const ids = (s: string) => rows.filter((r) => r.state === s).map((r) => Number(r.field_id));
  const changed = to === "active"
    ? [...await setFieldsStatus(c, ids("hidden"), ["hidden"], "active"), ...await setFieldsStatus(c, ids("archived"), ["archived"], "active")]
    : to === "hidden"
      ? [...await setFieldsStatus(c, ids("created"), ["active"], "hidden"), ...await setFieldsStatus(c, ids("archived"), ["archived"], "hidden")]
      : await setFieldsStatus(c, [...ids("created"), ...ids("hidden")], ["active", "hidden"], "archived");
  if (changed.length) await c.query("UPDATE plugin_fields SET state = $3, updated_at = now() WHERE plugin_key = $1 AND field_id = ANY($2::int[])", [key, changed, target]);
  await c.query("UPDATE plugin_fields SET state = 'created', updated_at = now() WHERE plugin_key = $1 AND state IN ('hidden', 'archived') AND state <> $2 AND NOT (field_id = ANY($3::int[]))", [key, target, changed]);
  return changed.length;
}

/** Writes a plugin's two states and what follows from them (enabled, uninstalled_at; its fields when the result changes). */
async function setState(c: Db, row: any, wp: WpState, admin: AdminState): Promise<{ from: Effective; to: Effective; fields: number }> {
  const from = effectiveOf(String(row.wp_state), String(row.admin_state)), to = effectiveOf(wp, admin);
  await c.query("UPDATE plugins SET wp_state = $2, admin_state = $3, enabled = $4, uninstalled_at = CASE WHEN $5::boolean THEN coalesce(uninstalled_at, now()) END, updated_at = now() WHERE id = $1",
    [row.id, wp, admin, to === "active", to === "archived"]);
  row.wp_state = wp;
  row.admin_state = admin;
  return { from, to, fields: from === to ? 0 : await moveFields(c, String(row.plugin_key), to) };
}
/** The Audit Log's note when the website switches a plugin on but an Admin keeps it off. */
const heldNote = (row: any) => (row.admin_state !== "on" ? { note: `An Admin ${row.admin_state === "uninstalled" ? "uninstalled" : "disabled"} it on the Plugins page: its fields stay off until an Admin switches it on.` } : {});
/** 031 is needed (the two states): without it nothing changes and the answer is "not set up". */
const probe = (c: Db) => c.query("SELECT wp_state, admin_state FROM plugins LIMIT 0");

export type SyncResult = { installed: number; updated: number; enabled: number; disabled: number; uninstalled: number; created: number; skipped: number; restored: number };

/** Applies the website's list of plugins and their fields (see the top of this file). One transaction; never deletes anything. */
export async function syncPlugins(pool: Pool, snap: Snapshot, actor: Actor = PLUGIN_ACTOR): Promise<{ ok: true; result: SyncResult } | Fail> {
  const out: SyncResult = { installed: 0, updated: 0, enabled: 0, disabled: 0, uninstalled: 0, created: 0, skipped: 0, restored: 0 };
  const c = await pool.connect();
  try {
    await c.query("BEGIN");
    await probe(c);
    const existing = new Map<string, any>((await c.query("SELECT * FROM plugins FOR UPDATE")).rows.map((r) => [String(r.plugin_key), r]));
    const sectors = new Map<string, number>((await c.query("SELECT id, slug FROM sectors WHERE NOT is_demo")).rows.map((r) => [String(r.slug), Number(r.id)]));
    for (const p of snap.plugins) {
      let row = existing.get(p.key);
      // new, installed again or a new version: a field for an unknown sector is reported (once, not on every identical list)
      const fresh = !row || row.wp_state === "deleted" || String(row.version ?? "") !== p.version;
      if (!row) {
        row = (await c.query("INSERT INTO plugins (plugin_key, name, version, description) VALUES ($1, $2, $3, $4) RETURNING *", [p.key, p.name, p.version, p.description])).rows[0];
        out.installed += 1;
        await log(c, actor, "plugin_install", Number(row.id), { plugin: p.key, name: p.name, version: p.version });
      } else {
        const was = { wp: String(row.wp_state), version: String(row.version ?? "") };
        await c.query("UPDATE plugins SET name = $2, version = $3, description = $4, updated_at = now() WHERE id = $1", [row.id, p.name, p.version, p.description]);
        if (was.wp !== "active") {
          // in the list again (activated, or installed again): its fields follow, unless an Admin switched it off
          const r = await setState(c, row, "active", row.admin_state);
          if (r.to === "active") out.restored += r.fields;
          if (was.wp === "deleted") {
            out.installed += 1;
            await log(c, actor, "plugin_install", Number(row.id), { plugin: p.key, name: p.name, version: p.version, again: true, fields: r.fields, ...heldNote(row) });
          } else {
            out.enabled += 1;
            await log(c, actor, "plugin_enable", Number(row.id), { plugin: p.key, name: p.name, fields: r.fields, ...heldNote(row) });
          }
        }
        if (was.version !== p.version && was.wp !== "deleted") {
          out.updated += 1;
          await log(c, actor, "plugin_update", Number(row.id), { plugin: p.key, name: p.name, from: was.version, to: p.version });
        }
      }
      const now = effectiveOf("active", String(row.admin_state)); // what a field it adds now starts as
      for (const f of p.fields) {
        const sectorId = sectors.get(f.sector);
        if (!sectorId) {
          if (fresh) {
            out.skipped += 1;
            await log(c, actor, "plugin_field_skip", Number(row.id), { plugin: p.key, name: p.name, field: f.name, sector: f.sector, note: "There is no such sector." });
          }
          continue;
        }
        const pf = (await c.query("SELECT * FROM plugin_fields WHERE plugin_key = $1 AND sector_id = $2 AND field_slug = $3", [p.key, sectorId, f.slug])).rows[0];
        if (pf && pf.state !== "skipped") {
          // known: the latest name and description are kept in the registry; the field itself is never overwritten
          await c.query("UPDATE plugin_fields SET field_name = $2, description = $3, updated_at = now() WHERE id = $1", [pf.id, f.name, f.description]);
          continue;
        }
        const made = await insertPluginField(c, { sectorId, slug: f.slug, name: f.name, description: f.description, pluginKey: p.key, active: now === "active" });
        if (!("clash" in made)) {
          out.created += 1;
          if (now === "archived") await setFieldsStatus(c, [made.id], ["hidden"], "archived");
          const state = HOLD[now];
          if (pf) await c.query("UPDATE plugin_fields SET state = $5, field_id = $2, note = NULL, field_name = $3, description = $4, updated_at = now() WHERE id = $1", [pf.id, made.id, f.name, f.description, state]);
          else await c.query("INSERT INTO plugin_fields (plugin_key, sector_id, field_slug, field_name, description, field_id, state) VALUES ($1, $2, $3, $4, $5, $6, $7)", [p.key, sectorId, f.slug, f.name, f.description, made.id, state]);
          await log(c, actor, "plugin_field_add", Number(row.id), { plugin: p.key, name: p.name, field: f.name, slug: f.slug, sector: f.sector, ...(now === "active" ? {} : { status: now }) });
        } else {
          const note = made.clash === "slug" ? `The field "${made.with}" already has the link code "${f.slug}" in this sector.`
            : made.clash === "name" ? `A field called "${made.with}" is already in this sector.` : "This sector has the most fields it can have.";
          if (!pf) {
            out.skipped += 1;
            await c.query("INSERT INTO plugin_fields (plugin_key, sector_id, field_slug, field_name, description, state, note) VALUES ($1, $2, $3, $4, $5, 'skipped', $6)", [p.key, sectorId, f.slug, f.name, f.description, note]);
            await log(c, actor, "plugin_field_skip", Number(row.id), { plugin: p.key, name: p.name, field: f.name, slug: f.slug, sector: f.sector, note });
          } else {
            await c.query("UPDATE plugin_fields SET note = $2, field_name = $3, description = $4, updated_at = now() WHERE id = $1", [pf.id, note, f.name, f.description]);
          }
        }
      }
    }
    for (const [key, row] of existing) {
      if (snap.plugins.some((p) => p.key === key)) continue;
      if (snap.uninstalled.includes(key)) {
        if (row.wp_state === "deleted") continue;
        out.uninstalled += 1;
        const r = await setState(c, row, "deleted", row.admin_state);
        await log(c, actor, "plugin_uninstall", Number(row.id), { plugin: key, name: row.name, fields: r.fields });
      } else if (row.wp_state === "active") {
        out.disabled += 1;
        const r = await setState(c, row, "inactive", row.admin_state);
        await log(c, actor, "plugin_disable", Number(row.id), { plugin: key, name: row.name, fields: r.fields });
      }
    }
    await c.query("COMMIT");
    return { ok: true, result: out };
  } catch (e) {
    await c.query("ROLLBACK").catch(() => undefined);
    if (missing(e)) return NOT_SET_UP();
    throw e;
  } finally {
    c.release();
  }
}

/** The Plugins page (Admins): the Enabled switch. Off hides the plugin's fields from members; on brings them back (also after "Uninstall"),
 *  as far as WordPress allows: a plugin deactivated or deleted there keeps its fields off until it is back on the website. */
export async function setPluginEnabled(pool: Pool, admin: { id: number; name: string }, key: string, enabled: boolean): Promise<{ ok: true; message: string } | Fail> {
  return adminChange(pool, admin, key, async (c, row, actor) => {
    const wanted: AdminState = enabled ? "on" : "disabled";
    if (row.admin_state === wanted || (!enabled && row.admin_state === "uninstalled")) return { ok: true, message: enabled ? "It is on already." : "It is off already." };
    const r = await setState(c, row, row.wp_state, wanted);
    const site = r.to === "active" || !enabled ? "" : row.wp_state === "deleted" ? "It was deleted in WordPress: its fields stay archived until it is installed there again." : "It is deactivated in WordPress: its fields stay hidden until it is activated there.";
    await log(c, actor, enabled ? "plugin_enable" : "plugin_disable", Number(row.id), { plugin: row.plugin_key, name: row.name, fields: r.fields, ...(site ? { note: site } : {}) });
    if (!enabled) return { ok: true, message: `${row.name} is disabled: ${plural(r.fields)} switched off for members. Contributions keep their fields.` };
    return { ok: true, message: site ? `${row.name} is on in the portal. ${site}` : `${row.name} is enabled: ${plural(r.fields)} back for members.` };
  });
}
/** The Plugins page (Admins): "Uninstall" in the portal: its fields are archived, every contribution is kept. The website never brings it
 *  back; the Enabled switch does. */
export async function uninstallPlugin(pool: Pool, admin: { id: number; name: string }, key: string): Promise<{ ok: true; message: string } | Fail> {
  return adminChange(pool, admin, key, async (c, row, actor) => {
    if (row.admin_state === "uninstalled") return { ok: true, message: "It is uninstalled already." };
    const r = await setState(c, row, row.wp_state, "uninstalled");
    await log(c, actor, "plugin_uninstall", Number(row.id), { plugin: row.plugin_key, name: row.name, fields: r.fields });
    return { ok: true, message: `${row.name} is uninstalled from the portal: ${plural(r.fields)} archived. Every contribution is kept. To bring it back, switch it on here; to remove the plugin itself, delete it in WordPress.` };
  });
}
async function adminChange(pool: Pool, admin: { id: number; name: string }, key: string,
  fn: (c: Db, row: any, actor: Actor) => Promise<{ ok: true; message: string } | Fail>): Promise<{ ok: true; message: string } | Fail> {
  if (!KEY.test(key) || key.length > 60) return fail(404, "NOT_FOUND", "We could not find that plugin.");
  const c = await pool.connect();
  try {
    await c.query("BEGIN");
    await probe(c);
    if (!(await c.query("SELECT 1 FROM users WHERE id = $1 AND role = 'admin'", [admin.id])).rows[0]) { await c.query("ROLLBACK"); return fail(403, "FORBIDDEN", "You do not have access to this."); }
    const row = (await c.query("SELECT * FROM plugins WHERE plugin_key = $1 FOR UPDATE", [key])).rows[0];
    if (!row) { await c.query("ROLLBACK"); return fail(404, "NOT_FOUND", "We could not find that plugin."); }
    const r = await fn(c, row, { id: admin.id, name: admin.name, role: "admin" });
    await c.query(r.ok ? "COMMIT" : "ROLLBACK");
    return r;
  } catch (e) {
    await c.query("ROLLBACK").catch(() => undefined);
    if (missing(e)) return NOT_SET_UP();
    throw e;
  } finally {
    c.release();
  }
}

export type PluginView = {
  key: string; name: string; version: string; description: string;
  enabled: boolean; state: Effective; wpState: WpState; adminState: AdminState; // enabled: its fields are on for members
  uninstalledAt: string | null; installedAt: string; updatedAt: string;
  sectors: { slug: string; name: string }[]; counts: { created: number; skipped: number; hidden: number; archived: number };
  fields: { sector: string; sectorName: string; slug: string; name: string; state: string; status: string; note: string; contributions: number }[];
};
const iso = (v: unknown) => (v ? new Date(v as string).toISOString() : null);

/** The Plugins page's list: every plugin with its sectors, its fields (state, status, contributions) and its numbers. null = not set up. */
export async function listPlugins(db: Db): Promise<PluginView[] | null> {
  try {
    await probe(db);
    const plugins = (await db.query("SELECT * FROM plugins ORDER BY uninstalled_at IS NOT NULL, name, plugin_key")).rows;
    const pfs = (await db.query("SELECT pf.*, s.slug AS sector_slug, s.name AS sector_name FROM plugin_fields pf JOIN sectors s ON s.id = pf.sector_id ORDER BY s.sort_order, s.name, pf.field_name")).rows;
    const ids = pfs.filter((r) => r.field_id !== null).map((r) => Number(r.field_id));
    const details = await fieldDetails(db, ids);
    const uses = new Map<number, number>();
    if (ids.length) {
      for (const sqlText of ["SELECT robot_type_id AS id, count(DISTINCT contribution_id)::int AS n FROM contribution_scopes WHERE robot_type_id = ANY($1::int[]) GROUP BY 1",
        "SELECT field_id AS id, count(*)::int AS n FROM cw_contributions WHERE field_id = ANY($1::int[]) GROUP BY 1"]) {
        try { for (const r of (await db.query(sqlText, [ids])).rows) uses.set(Number(r.id), (uses.get(Number(r.id)) ?? 0) + Number(r.n)); } catch (e) { if (!["42P01", "42703"].includes(code(e))) throw e; }
      }
    }
    return plugins.map((p) => {
      const mine = pfs.filter((r) => r.plugin_key === p.plugin_key);
      const sectors = Array.from(new Map(mine.map((r) => [String(r.sector_slug), String(r.sector_name)])).entries()).map(([slug, name]) => ({ slug, name }));
      const counts = { created: 0, skipped: 0, hidden: 0, archived: 0 } as PluginView["counts"];
      for (const r of mine) if (r.state in counts) counts[r.state as keyof PluginView["counts"]] += 1;
      return {
        key: String(p.plugin_key), name: String(p.name), version: String(p.version ?? ""), description: String(p.description ?? ""), enabled: p.enabled === true,
        state: effectiveOf(String(p.wp_state), String(p.admin_state)), wpState: p.wp_state as WpState, adminState: p.admin_state as AdminState,
        uninstalledAt: iso(p.uninstalled_at), installedAt: iso(p.installed_at)!, updatedAt: iso(p.updated_at)!, sectors, counts,
        fields: mine.map((r) => {
          const d = r.field_id !== null ? details.get(Number(r.field_id)) : undefined;
          return { sector: String(r.sector_slug), sectorName: String(r.sector_name), slug: String(r.field_slug), name: d?.name ?? String(r.field_name),
            state: String(r.state), status: d?.status ?? "", note: String(r.note ?? ""), contributions: r.field_id !== null ? uses.get(Number(r.field_id)) ?? 0 : 0 };
        }),
      };
    });
  } catch (e) {
    if (["42P01", "42703"].includes(code(e))) { logDbError("admin plugins", e); return null; } // the missing table or column, in the server log
    throw e;
  }
}
