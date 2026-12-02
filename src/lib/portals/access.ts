// The role portals' server side: Role verification (the minimal gate for the roles that may later see student or school data) and the
// count beside My Contributions. The person always comes from the verified session (getCurrentUser), never from the request.
// Verification is two columns on the existing users table (migration 035): role_verified_at and role_verified_by. Without 035, or if
// the read fails, a sensitive role counts as NOT verified (fail closed); every other role needs no check.
import { ROLES } from "../roles";
import { isSensitiveRole, SENSITIVE_ROLES } from "./portalMap";

type Db = { query: (sql: string, params?: unknown[]) => Promise<{ rows: any[] }> };
const missing = (e: unknown) => ["42P01", "42703"].includes((e as { code?: string } | null)?.code ?? "");
const labelOf = (code: string) => ROLES.find((r) => r[0] === code)?.[1] ?? code;

/** Has an administrator verified this person's role? Roles that are not sensitive need no check. Fails closed. */
export async function roleVerified(db: Db, user: { id: string | number; role: string }): Promise<boolean> {
  if (!isSensitiveRole(user.role)) return true;
  try {
    const { rows } = await db.query("SELECT role_verified_at FROM users WHERE id = $1", [user.id]);
    return rows[0]?.role_verified_at != null;
  } catch (e) {
    if (!missing(e)) console.error("portal: the role verification could not be read"); // no ids or details in logs
    return false;
  }
}

export type Refusal = { ok: false; status: 403 | 404 | 503; error: string; message: string };
const refuse = (status: Refusal["status"], error: string, message: string): Refusal => ({ ok: false, status, error, message });

// ---- Role verification (administrators only: the caller has already run requireAdmin / requireAdminPage) ---------------------------

export type QueueRow = { userId: string; name: string; email: string; role: string; roleLabel: string; since: string };

/** People with a sensitive role that no administrator has verified yet, oldest first. ready = false: 035 is not applied. */
export async function verificationQueue(db: Db, limit = 200): Promise<{ ready: boolean; rows: QueueRow[] }> {
  try {
    const { rows } = await db.query(
      `SELECT id, full_name, email, role, created_at FROM users WHERE role = ANY($1::text[]) AND role_verified_at IS NULL
        ORDER BY created_at, id LIMIT ${Math.max(1, Math.min(500, Math.floor(limit)))}`, [[...SENSITIVE_ROLES]]);
    return {
      ready: true,
      rows: rows.map((r) => ({ userId: String(r.id), name: String(r.full_name ?? ""), email: String(r.email ?? ""), role: String(r.role),
        roleLabel: labelOf(String(r.role)), since: new Date(r.created_at).toISOString() })),
    };
  } catch (e) {
    if (!missing(e)) throw e;
    return { ready: false, rows: [] };
  }
}

/** How many sensitive roles wait (the Overview's count), or null when 035 is not applied. */
export async function waitingCount(db: Db): Promise<number | null> {
  try {
    const { rows } = await db.query("SELECT count(*)::int AS n FROM users WHERE role = ANY($1::text[]) AND role_verified_at IS NULL", [[...SENSITIVE_ROLES]]);
    return Number(rows[0]?.n ?? 0);
  } catch (e) {
    if (!missing(e)) throw e;
    return null;
  }
}

/** Approve a person's role. Unknown person, a malformed id, or a role that needs no check: 404. Already verified: nothing changes. */
export async function approveRole(db: Db, admin: { id: string | number }, userId: unknown): Promise<{ ok: true; name: string; roleLabel: string } | Refusal> {
  if ((typeof userId !== "string" && typeof userId !== "number") || !/^\d{1,18}$/.test(String(userId))) return refuse(404, "NOT_FOUND", "We could not find that person.");
  let u: any;
  try {
    u = (await db.query("SELECT id, full_name, role, role_verified_at FROM users WHERE id = $1", [String(userId)])).rows[0];
  } catch (e) {
    if (missing(e)) return refuse(503, "NOT_SET_UP", "Role verification is not set up yet. Contact your developer.");
    throw e;
  }
  if (!u) return refuse(404, "NOT_FOUND", "We could not find that person.");
  if (!isSensitiveRole(u.role)) return refuse(404, "NOT_FOUND", "That role is not checked by an administrator.");
  await db.query("UPDATE users SET role_verified_at = now(), role_verified_by = $2 WHERE id = $1 AND role_verified_at IS NULL", [u.id, admin.id]);
  return { ok: true, name: String(u.full_name ?? ""), roleLabel: labelOf(String(u.role)) };
}

/** Each listed person's verification for Users & Roles' extra column: "verified" / "pending", or "" for roles that need no check. */
export async function verificationOf(db: Db, users: Array<{ id: string; role: string }>): Promise<{ ready: boolean; map: Map<string, "verified" | "pending" | ""> }> {
  const map = new Map<string, "verified" | "pending" | "">();
  const sensitive = users.filter((u) => isSensitiveRole(u.role));
  for (const u of users) map.set(u.id, "");
  if (!sensitive.length) return { ready: true, map };
  try {
    const { rows } = await db.query("SELECT id, role_verified_at FROM users WHERE id = ANY($1::bigint[])", [sensitive.map((u) => u.id)]);
    for (const r of rows) map.set(String(r.id), r.role_verified_at != null ? "verified" : "pending");
    return { ready: true, map };
  } catch (e) {
    if (!missing(e)) throw e;
    for (const u of sensitive) map.set(u.id, "pending");
    return { ready: false, map };
  }
}

// ---- My Contributions count ---------------------------------------------------------------------------------------------------------

/**
 * The number beside "My Contributions" in a portal's sidebar: everything the existing My Contributions page lists for this person (ideas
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

// ---- demo accounts ------------------------------------------------------------------------------------------------------------------

/** The reserved, undeliverable domain every demo account uses (the same as scripts/seed-contribution-demo.mjs). */
export const DEMO_DOMAIN = "demo.robovalley.test";

/** A demo account on a copy where demo data is allowed (never Vercel Production): it may see the demo tips. */
export function demoAccount(user: { email: string }, env: NodeJS.ProcessEnv = process.env): boolean {
  if (env.VERCEL_ENV === "production") return false;
  if (!String(user.email ?? "").toLowerCase().endsWith("@" + DEMO_DOMAIN)) return false;
  return /^(1|true|yes)$/i.test(String(env.DEMO_MODE ?? "").trim()) || env.NODE_ENV !== "production";
}
