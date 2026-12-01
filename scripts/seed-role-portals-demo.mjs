// DEMO accounts for the role portals, for a LOCAL or PREVIEW copy of the site ONLY: one account for each of the 12 roles, a Contributor,
// a Trainer still waiting for Role verification, the College partner pending as in the reference demo, a Moderator and an Admin. They
// let a reviewer open every portal; the portals show only what the app already has for them (no invented records).
//
//   DEMO_MODE=1 npm run seed:portals-demo -- --expect-db <database name>               # dry run: the plan; connects to nothing
//   DEMO_MODE=1 npm run seed:portals-demo -- --expect-db <database name> --apply       # add them (safe to repeat: replaces its own rows)
//   DEMO_MODE=1 npm run demo:portals:remove -- --expect-db <database name> --apply     # remove ONLY these demo accounts
//   ... --preview-host <host>   a PREVIEW database (not on this computer): only that exact host name is accepted
//
// SAFETY (the same guards as scripts/seed-contribution-demo.mjs, reused from it): never run automatically (no build step or deploy hook
// calls it); refuses unless DEMO_MODE=1 is set, neither NODE_ENV nor VERCEL_ENV is "production", --expect-db names the database in
// DATABASE_URL, the database is on this computer (or is exactly --preview-host), every migration (035 included) is applied, and it holds
// at most 25 real accounts (more looks like a live site). NEVER production.
// HOW DEMO RECORDS ARE TOLD APART (so removal never touches real data): the accounts have e-mails "portal.<key>@demo.robovalley.test"
// (the reserved, undeliverable demo domain; PORTAL_DEMO_EMAILS). Their passwords are made up on each run and printed once. Their
// moderator sectors go with the accounts; the Audit Log rows of Role verification about them are removed with them.
// It never changes another seed's records (the contribution demo, the Student Dashboard's sample) or any real account.
import bcrypt from "bcryptjs";
import pg from "pg";
import { randomBytes } from "node:crypto";
import { pathToFileURL } from "node:url";
import { assertDemoTarget, assertSafeDatabase, DEMO_DOMAIN } from "./seed-contribution-demo.mjs";

const at = (key) => `portal.${key}@${DEMO_DOMAIN}`;
// [key, name, role, { verified (sensitive roles), moderator }]
export const PORTAL_DEMO_USERS = [
  ["student", "Divya Rao", "ST", {}],
  ["parent", "Lakshmi Rao", "PA", {}],
  ["teacher", "Anita Sharma", "TC", { verified: true }],
  ["schooladmin", "K. Srinivas", "SA", { verified: true }],
  ["management", "Dr. Meera Iyer", "MG", { verified: true }],
  ["mentor", "Ravi Kumar", "ME", { verified: true }],
  ["trainer", "Sneha Reddy", "TR", { verified: true }],
  ["artisan", "Venkatesh Kondapalli", "AR", {}],
  ["kitmaker", "Shakti Kits (Arjun)", "KS", {}],
  ["printing", "PrintForge 3D (Farah)", "FS", {}],
  ["csr", "Sahyadri Foundation", "SP", { verified: true }],
  ["college", "Nexa Robotics (Imran)", "IP", { verified: false }], // pending, as in the reference demo
  ["contributor", "Rao Contributor", "ME", { verified: true }],
  ["pending", "Rahul Verma", "TR", { verified: false }],
  ["moderator", "Kiran Moderator", "moderator", { moderator: true }],
  ["admin", "RoboValley Admin", "admin", {}],
].map(([key, name, role, o]) => ({ key, name, role, ...o }));
export const PORTAL_DEMO_EMAILS = PORTAL_DEMO_USERS.map((u) => at(u.key));
const SENSITIVE = ["TC", "SA", "MG", "ME", "TR", "SP", "IP"];
export const DEMO_MODERATOR_SECTORS = ["agriculture-dairy", "healthcare"]; // used only if those sectors exist (they are not created here)

/** What --apply would add (pure: for the dry run and the tests). */
export function plan() {
  return PORTAL_DEMO_USERS.map((u) => `${at(u.key).padEnd(44)} ${u.name.padEnd(34)} ${u.role}${SENSITIVE.includes(u.role) && !u.verified ? "  (pending verification)" : ""}`);
}

/** Removes ONLY this seed's records. Returns how many accounts went. Safe on a database without them. */
export async function removePortalDemo(db) {
  const ids = (await db.query("SELECT id FROM users WHERE lower(email) = ANY($1::text[])", [PORTAL_DEMO_EMAILS])).rows.map((r) => r.id);
  if (!ids.length) return 0;
  // the Audit Log is append-only: its rule is lifted for this one delete only, inside the caller's transaction (as scripts/
  // seed-contribution-demo.mjs does), so a failure puts it back. No Audit Log before migration 030: nothing to remove there.
  if ((await db.query("SELECT to_regclass('audit_log') IS NOT NULL AS ok")).rows[0]?.ok === true) {
    await db.query("ALTER TABLE audit_log DISABLE TRIGGER audit_log_append_only");
    await db.query("DELETE FROM audit_log WHERE target_type = 'user' AND action = 'role_verified' AND target_id = ANY($1::bigint[])", [ids]);
    await db.query("ALTER TABLE audit_log ENABLE TRIGGER audit_log_append_only");
  }
  return (await db.query("DELETE FROM users WHERE id = ANY($1::bigint[])", [ids])).rowCount ?? 0; // moderator sectors: ON DELETE CASCADE
}

/** Adds the demo accounts (replacing an earlier run's), in one transaction. Returns { ids, passwords }. */
export async function seedPortalDemo(db) {
  const ids = {}, passwords = {};
  await db.query("BEGIN");
  try {
    await removePortalDemo(db);
    for (const u of PORTAL_DEMO_USERS) {
      passwords[u.key] = randomBytes(9).toString("base64url");
      ids[u.key] = Number((await db.query(
        `INSERT INTO users (full_name, email, mobile, role, district, preferred_language, age_category, password_hash, email_verification, must_change_password, profile)
         VALUES ($1, $2, '9876543210', $3, 'Guntur', 'English', 'adult', $4, 'email', false, $5::jsonb) RETURNING id`,
        [u.name, at(u.key), u.role, await bcrypt.hash(passwords[u.key], 8), JSON.stringify({ demo: true })])).rows[0].id);
      if (u.moderator) await db.query("UPDATE users SET is_moderator = true WHERE id = $1", [ids[u.key]]);
      if (u.verified) await db.query("UPDATE users SET role_verified_at = now() WHERE id = $1", [ids[u.key]]); // Role verification (035)
    }
    try {
      for (const slug of DEMO_MODERATOR_SECTORS) {
        await db.query("INSERT INTO moderator_sectors (user_id, sector_id) SELECT $1, id FROM sectors WHERE slug = $2 ON CONFLICT DO NOTHING", [ids.moderator, slug]);
      }
    } catch (e) { if (!["42P01", "42703"].includes(e?.code)) throw e; } // no per-sector moderators before 030: they review every sector
    await db.query("COMMIT");
    return { ids, passwords };
  } catch (e) {
    await db.query("ROLLBACK");
    throw e;
  }
}

export async function main(argv, { remove = false } = {}) {
  const arg = (k) => { const i = argv.indexOf(k); return i >= 0 ? argv[i + 1] : undefined; };
  const name = assertDemoTarget({ url: process.env.DATABASE_URL, expectDb: arg("--expect-db"), previewHost: arg("--preview-host") });
  if (!argv.includes("--apply")) {
    console.log(`DRY RUN for database "${name}" (nothing was changed). ${remove ? "Would remove these demo accounts:" : "Would add these demo accounts:"}`);
    for (const l of plan()) console.log("  " + l);
    console.log("Add --apply to do it.");
    return;
  }
  const db = new pg.Client({ connectionString: process.env.DATABASE_URL });
  await db.connect();
  try {
    await assertSafeDatabase(db);
    if (remove) {
      await db.query("BEGIN");
      try { const n = await removePortalDemo(db); await db.query("COMMIT"); console.log(`Removed ${n} role-portal demo account(s) and their records from "${name}".`); }
      catch (e) { await db.query("ROLLBACK"); throw e; }
      return;
    }
    const r = await seedPortalDemo(db);
    console.log(`Added ${Object.keys(r.ids).length} role-portal demo accounts to "${name}". Passwords are shown ONCE; they exist only in this database:`);
    for (const u of PORTAL_DEMO_USERS) console.log(`  ${at(u.key).padEnd(44)} ${r.passwords[u.key]}`);
  } finally {
    await db.end();
  }
}

if (import.meta.url === pathToFileURL(process.argv[1] ?? "").href) {
  main(process.argv.slice(2)).catch((e) => { console.error(String(e && e.message ? e.message : e)); process.exit(1); });
}
