// The role portals' server side: which roles a person holds, which one they are using, whether an administrator has verified it, their
// "Your first month" ticks, the Role verification queue and decisions, and when sample data may be shown. Every function takes the
// person from the verified session (getCurrentUser), never from the request; a role or id sent by the browser is only ever checked
// against what the database says. Without migration 035 (user_roles, portal_checklist) everything keeps working: a person then holds
// only their main role, a sensitive role counts as NOT verified (fail closed), and ticks are not saved.
import { ROLE_CODES, ROLES } from "../roles";
import { isSensitiveRole, SENSITIVE_ROLES } from "./portalMap";
import { VALUE } from "../roleValue";

type Db = { query: (sql: string, params?: unknown[]) => Promise<{ rows: any[] }> };
export type Verification = "verified" | "pending" | "documents_requested";
export type HeldRole = { code: string; label: string; status: Verification; main: boolean };
export type PortalState = { ready: boolean; roles: HeldRole[]; active: HeldRole };

const missing = (e: unknown) => ["42P01", "42703"].includes((e as { code?: string } | null)?.code ?? "");
const labelOf = (code: string) => ROLES.find((r) => r[0] === code)?.[1] ?? code;
const STATUSES: Verification[] = ["verified", "pending", "documents_requested"];

/** A role's verification: what the row says, or (no row) pending for a sensitive role and verified for the others. */
export function statusOf(code: string, rowStatus: unknown): Verification {
  if (!isSensitiveRole(code)) return "verified";
  return STATUSES.includes(rowStatus as Verification) ? (rowStatus as Verification) : "pending";
}

/** The roles a member holds (main role first) and the one they use now (the one used last). Only the 12 member roles count. */
export async function portalState(db: Db, user: { id: string | number; role: string }): Promise<PortalState> {
  const main = String(user.role);
  let rows: Array<{ role: string; status: string; last_used_at: Date | string | null }> = [];
  let ready = true;
  try {
    rows = (await db.query("SELECT role, status, last_used_at FROM user_roles WHERE user_id = $1", [user.id])).rows;
  } catch (e) {
    if (!missing(e)) throw e;
    ready = false; // 035 not applied yet: the main role only
  }
  const byCode = new Map(rows.filter((r) => ROLE_CODES.includes(String(r.role))).map((r) => [String(r.role), r]));
  const codes = [main, ...ROLE_CODES.filter((c) => c !== main && byCode.has(c))].filter((c) => ROLE_CODES.includes(c));
  const roles: HeldRole[] = codes.map((c) => ({ code: c, label: labelOf(c), status: statusOf(c, byCode.get(c)?.status), main: c === main }));
  let active = roles[0] ?? { code: main, label: labelOf(main), status: statusOf(main, null), main: true };
  let last = -Infinity;
  for (const r of roles) {
    const t = byCode.get(r.code)?.last_used_at;
    const ms = t ? new Date(t).getTime() : NaN;
    if (Number.isFinite(ms) && ms > last) { last = ms; active = r; }
  }
  return { ready, roles, active };
}

export type Refusal = { ok: false; status: 403 | 404 | 503; error: string; message: string };
const refuse = (status: Refusal["status"], error: string, message: string): Refusal => ({ ok: false, status, error, message });

/** Remembers the role the person switched to. A role they do not hold: 403 (nothing is written). */
export async function switchRole(db: Db, user: { id: string | number; role: string }, role: unknown): Promise<{ ok: true; role: string } | Refusal> {
  const state = await portalState(db, user);
  const held = state.roles.find((r) => r.code === role);
  if (!held) return refuse(403, "FORBIDDEN", "You do not have that role.");
  if (!state.ready) return refuse(503, "NOT_SET_UP", "Switching roles is not set up yet. Please try again later.");
  await db.query(
    `INSERT INTO user_roles (user_id, role, status, last_used_at) VALUES ($1, $2, $3, now())
     ON CONFLICT (user_id, role) DO UPDATE SET last_used_at = now()`, [user.id, held.code, held.status]);
  return { ok: true, role: held.code };
}

/** The first-month lines of a role (roleValue.ts), the same list the Join page's "View value" shows. */
export const monthOf = (role: string): string[] => VALUE[role]?.[2] ?? [];

/** The ticked lines of the person's checklist for a role. ready = false: not saved anywhere yet (035 not applied). */
export async function checklistFor(db: Db, userId: string | number, role: string): Promise<{ ready: boolean; done: number[] }> {
  try {
    const { rows } = await db.query("SELECT item FROM portal_checklist WHERE user_id = $1 AND role = $2 ORDER BY item", [userId, role]);
    return { ready: true, done: rows.map((r) => Number(r.item)) };
  } catch (e) {
    if (!missing(e)) throw e;
    return { ready: false, done: [] };
  }
}

/** Ticks or unticks one line, for a role the person holds and is using. Anything else: 403/404, nothing written. */
export async function setChecklist(db: Db, user: { id: string | number; role: string }, role: unknown, item: unknown, done: unknown) {
  const state = await portalState(db, user);
  if (!state.roles.some((r) => r.code === role)) return refuse(403, "FORBIDDEN", "That checklist is not yours.");
  const n = Number(item);
  if (!Number.isInteger(n) || n < 0 || n >= monthOf(String(role)).length || typeof done !== "boolean") return refuse(404, "NOT_FOUND", "That checklist line does not exist.");
  try {
    if (done) await db.query("INSERT INTO portal_checklist (user_id, role, item) VALUES ($1, $2, $3) ON CONFLICT DO NOTHING", [user.id, role, n]);
    else await db.query("DELETE FROM portal_checklist WHERE user_id = $1 AND role = $2 AND item = $3", [user.id, role, n]);
  } catch (e) {
    if (!missing(e)) throw e;
    return refuse(503, "NOT_SET_UP", "Your checklist can't be saved yet. Please try again later.");
  }
  return { ok: true as const, ...(await checklistFor(db, user.id, String(role))) };
}

// ---- Role verification (administrators only: the caller has already run requireAdmin / requireAdminPage) ---------------------------

export type QueueRow = { userId: string; name: string; email: string; role: string; roleLabel: string; status: Verification; since: string; main: boolean };

/** Sensitive roles that wait for an administrator: rows that are not verified, plus main roles that have no row yet. */
export async function verificationQueue(db: Db, limit = 200): Promise<{ ready: boolean; rows: QueueRow[] }> {
  const toRow = (r: any): QueueRow => ({
    userId: String(r.id), name: String(r.full_name ?? ""), email: String(r.email ?? ""), role: String(r.role), roleLabel: labelOf(String(r.role)),
    status: statusOf(String(r.role), r.status), since: new Date(r.since).toISOString(), main: r.main === true,
  });
  try {
    const { rows } = await db.query(
      `SELECT u.id, u.full_name, u.email, x.role, x.status, x.since, (x.role = u.role) AS main
         FROM (SELECT ur.user_id, ur.role, ur.status, ur.requested_at AS since FROM user_roles ur WHERE ur.status <> 'verified'
               UNION ALL
               SELECT u2.id, u2.role, 'pending', u2.created_at FROM users u2
                WHERE NOT EXISTS (SELECT 1 FROM user_roles r WHERE r.user_id = u2.id AND r.role = u2.role)) x
         JOIN users u ON u.id = x.user_id
        WHERE x.role = ANY($1::text[])
        ORDER BY x.since, u.id LIMIT ${Math.max(1, Math.min(500, Math.floor(limit)))}`, [[...SENSITIVE_ROLES]]);
    return { ready: true, rows: rows.map(toRow) };
  } catch (e) {
    if (!missing(e)) throw e;
    return { ready: false, rows: [] };
  }
}

/** How many sensitive roles wait (the Overview's count), or null when 035 is not applied. */
export async function waitingCount(db: Db): Promise<number | null> {
  try {
    const { rows } = await db.query(
      `SELECT (SELECT count(*) FROM user_roles WHERE status <> 'verified' AND role = ANY($1::text[]))
            + (SELECT count(*) FROM users u WHERE u.role = ANY($1::text[]) AND NOT EXISTS (SELECT 1 FROM user_roles r WHERE r.user_id = u.id AND r.role = u.role)) AS n`,
      [[...SENSITIVE_ROLES]]);
    return Number(rows[0]?.n ?? 0);
  } catch (e) {
    if (!missing(e)) throw e;
    return null;
  }
}

/** Approve a role, or ask for more documents. The person must exist and hold that sensitive role (else 404). */
export async function decideRole(db: Db, admin: { id: string | number }, userId: unknown, role: unknown, action: unknown):
  Promise<{ ok: true; status: Verification; name: string; roleLabel: string } | Refusal> {
  if (action !== "approve" && action !== "documents") return refuse(404, "NOT_FOUND", "Unknown action.");
  if (!isSensitiveRole(role)) return refuse(404, "NOT_FOUND", "That role is not checked by an administrator.");
  if (typeof userId !== "string" && typeof userId !== "number") return refuse(404, "NOT_FOUND", "We could not find that person.");
  if (!/^\d{1,18}$/.test(String(userId))) return refuse(404, "NOT_FOUND", "We could not find that person.");
  const u = (await db.query("SELECT id, full_name, role FROM users WHERE id = $1", [String(userId)])).rows[0];
  if (!u) return refuse(404, "NOT_FOUND", "We could not find that person.");
  const state = await portalState(db, { id: u.id, role: String(u.role) });
  if (!state.roles.some((r) => r.code === role)) return refuse(404, "NOT_FOUND", "That person does not hold that role.");
  if (!state.ready) return refuse(503, "NOT_SET_UP", "Role verification is not set up yet. Contact your developer.");
  const status: Verification = action === "approve" ? "verified" : "documents_requested";
  await db.query(
    `INSERT INTO user_roles (user_id, role, status, decided_at, decided_by) VALUES ($1, $2, $3, now(), $4)
     ON CONFLICT (user_id, role) DO UPDATE SET status = EXCLUDED.status, decided_at = now(), decided_by = EXCLUDED.decided_by`,
    [u.id, role, status, admin.id]);
  return { ok: true, status, name: String(u.full_name ?? ""), roleLabel: labelOf(String(role)) };
}

/** Each listed person's roles with their verification (Users & Roles' extra columns). Empty map without 035. */
export async function rolesOfUsers(db: Db, users: Array<{ id: string; role: string }>): Promise<{ ready: boolean; map: Map<string, HeldRole[]> }> {
  const map = new Map<string, HeldRole[]>();
  if (!users.length) return { ready: true, map };
  let rows: any[] = [];
  let ready = true;
  try {
    rows = (await db.query("SELECT user_id, role, status FROM user_roles WHERE user_id = ANY($1::bigint[])", [users.map((u) => u.id)])).rows;
  } catch (e) {
    if (!missing(e)) throw e;
    ready = false;
  }
  for (const u of users) {
    if (!ROLE_CODES.includes(u.role)) continue; // administrators and moderator accounts have no member role
    const mine = rows.filter((r) => String(r.user_id) === u.id);
    const extra = ROLE_CODES.filter((c) => c !== u.role && mine.some((r) => r.role === c));
    map.set(u.id, [u.role, ...extra].map((c) => ({ code: c, label: labelOf(c), status: statusOf(c, mine.find((r) => r.role === c)?.status), main: c === u.role })));
  }
  return { ready, map };
}

/**
 * The number next to "My Contributions" in a role portal's sidebar: everything the My Contributions page lists for this person (ideas
 * sent with the new workflow and items sent with the current form). A database without one of the tables counts the other; null when
 * nothing could be read (the sidebar then shows no number).
 */
export async function myContributionCount(db: Db, userId: string | number): Promise<number | null> {
  let n = 0, read = false;
  for (const table of ["contributions", "cw_contributions"]) {
    try {
      n += Number((await db.query(`SELECT count(*)::int AS n FROM ${table} WHERE user_id = $1`, [userId])).rows[0]?.n ?? 0);
      read = true;
    } catch (e) {
      if (!missing(e)) throw e;
    }
  }
  return read ? n : null;
}

// ---- Sample data and the demo account picker ----------------------------------------------------------------------------------------

/** The reserved, undeliverable domain every demo account uses (the same as scripts/seed-contribution-demo.mjs). */
export const DEMO_DOMAIN = "demo.robovalley.test";
const on = (v: unknown) => /^(1|true|yes)$/i.test(String(v ?? "").trim());

/**
 * May this account see the portals' sample data? Only a demo account (e-mail at DEMO_DOMAIN), never on Vercel Production, and only on
 * a development server or with DEMO_MODE=1 (a preview copy). Production has no demo accounts anyway: every seed refuses it.
 */
export function samplesFor(user: { email: string }, env: NodeJS.ProcessEnv = process.env): boolean {
  if (env.VERCEL_ENV === "production") return false;
  if (!String(user.email ?? "").toLowerCase().endsWith("@" + DEMO_DOMAIN)) return false;
  return on(env.DEMO_MODE) || env.NODE_ENV !== "production";
}

/**
 * Is the demo account picker (/demo/sign-in) switched on? Only with DEMO_MODE=1, and only on a development server or a Vercel
 * PREVIEW. A production build (Vercel Production, or `next build` + `next start` on any computer) never has it.
 */
export function demoPickerOn(env: NodeJS.ProcessEnv = process.env): boolean {
  if (!on(env.DEMO_MODE) || env.VERCEL_ENV === "production") return false;
  return env.NODE_ENV !== "production" || env.VERCEL_ENV === "preview";
}
