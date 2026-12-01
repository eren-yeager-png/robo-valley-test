#!/usr/bin/env node
// Is the database in DATABASE_URL the one the LIVE app uses? Run it before applying migrations to a database that is not on this
// computer. Migrations "went missing" because they were applied to another Neon branch than the one the app reads: every branch is
// called neondb, so --expect-db proves nothing, and a connection string copied from the same dialog as the endpoint proves nothing
// either. This asks the app itself (docs/migrations.md, section 3).
//
// How: it sends a few requests to the app's PUBLIC categories endpoint (each one, with its own query string so no cache answers it,
// is counted in the database the app writes to: api_rate_limits, migration 011) and checks that THIS database's count for that
// endpoint went up by as many; it also compares the public category data (the row count and upload time of each live dataset) with
// this database. Read only: this script writes nothing (the app counts its own requests). It prints counts and the verdict, never the
// connection string or any row.
//   node --env-file=<env file> scripts/live-db-check.mjs --app https://<the live app>
// Exit code 0: confirmed (the live app writes to this database); 1: not confirmed (do NOT apply); 2: could not check.
import { createHash } from "node:crypto";
import { pathToFileURL } from "node:url";

const RATE_SQL = "SELECT coalesce(sum(hits), 0)::int AS n FROM api_rate_limits WHERE key LIKE 'categories:%' AND window_start >= now() - interval '10 minutes'";
const LIVE_SQL = "SELECT category, row_count, uploaded_at FROM service_datasets WHERE status = 'active'";
const digest = (o) => createHash("sha256").update(JSON.stringify(Object.keys(o).sort().map((k) => [k, o[k]]))).digest("hex").slice(0, 12);

/**
 * The check itself (the command line below, and the tests). db: { query(sql) }; fetchFn: fetch; app: the app's address.
 * Returns { verdict: "confirmed" | "not-confirmed", sent, before, after, fingerprint: "match" | "differs" | "unknown" }.
 */
export async function checkLiveDatabase({ db, fetchFn = fetch, app, requests = 3, waitMs = 1500, sleep = (ms) => new Promise((r) => setTimeout(r, ms)) }) {
  const base = String(app || "").replace(/\/+$/, "");
  if (!/^https?:\/\/[^/]+$/.test(base)) throw new Error("--app must be the app's address, e.g. https://app.example.org");
  const count = async () => Number((await db.query(RATE_SQL)).rows[0].n);
  const before = await count();
  let last = null;
  for (let i = 0; i < requests; i++) {
    const r = await fetchFn(`${base}/api/services/categories?live-db-check=${Date.now()}-${i}`, { headers: { "cache-control": "no-cache" } });
    if (r.ok) last = await r.json().catch(() => null);
  }
  await sleep(waitMs);
  const after = await count();
  let fingerprint = "unknown";
  if (last && Array.isArray(last.categories)) {
    const live = Object.fromEntries(last.categories.filter((c) => c.active).map((c) => [c.slug, `${c.count}|${c.uploadedAt}`]));
    const rows = (await db.query(LIVE_SQL)).rows;
    const mine = Object.fromEntries(rows.map((x) => [x.category, `${x.row_count}|${new Date(x.uploaded_at).toISOString()}`]));
    fingerprint = digest(live) === digest(mine) ? "match" : "differs";
  }
  return { verdict: after - before >= requests ? "confirmed" : "not-confirmed", sent: requests, before, after, fingerprint };
}

async function main() {
  const at = process.argv.indexOf("--app");
  const app = at > 0 ? process.argv[at + 1] : "";
  if (!process.env.DATABASE_URL || !app) {
    console.error("Usage: node --env-file=<env file> scripts/live-db-check.mjs --app https://<the live app>");
    process.exit(2);
  }
  const { default: pg } = await import("pg");
  const pool = new pg.Pool({ connectionString: process.env.DATABASE_URL, max: 1 });
  try {
    const name = (await pool.query("SELECT current_database() AS db")).rows[0].db;
    const host = new URL(process.env.DATABASE_URL).hostname;
    const endpoint = (host.match(/^(ep-[a-z0-9-]+?)(-pooler)?\./) || [])[1] || "(not a Neon host)";
    const r = await checkLiveDatabase({ db: pool, app });
    console.log(`Database "${name}" on Neon endpoint ${endpoint}`);
    console.log(`Requests sent to ${app}: ${r.sent}; this database counted ${r.after - r.before} of them (${r.before} -> ${r.after} in the last 10 minutes)`);
    console.log(`Public category data compared with this database: ${r.fingerprint}`);
    if (r.verdict === "confirmed") {
      console.log(`CONFIRMED: the live app writes to this database. Apply with --expect-host ${endpoint}.`);
      process.exit(0);
    }
    console.log("NOT CONFIRMED: the live app did not count those requests here. It uses another database: do NOT apply migrations here.");
    process.exit(1);
  } catch (e) {
    console.error(`Could not check: ${String((e && e.message) || e).replace(/postgres(ql)?:\/\/\S+/g, "<connection string>")}`);
    process.exit(2);
  } finally {
    await pool.end().catch(() => undefined);
  }
}

if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) await main();
