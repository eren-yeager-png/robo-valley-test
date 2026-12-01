// Removes ALL demo and sample data from a LOCAL or PREVIEW copy of the site in one go: the contribution workflow's demo
// (scripts/seed-contribution-demo.mjs) and the sample data (scripts/seed-sample-data.mjs). Only records those two scripts made are
// removed, found by their flags and markers: cw_contributions.is_demo ideas, the reserved id ranges, the @demo.robovalley.test and
// @sample.robovalley.test accounts (and "rv-demo-" plugins an earlier demo seed added). Real records are never touched, and nothing ever
// runs on its own.
//
//   DEMO_MODE=1 npm run demo:remove -- --expect-db <database name>                          # dry run: says what it would do
//   DEMO_MODE=1 npm run demo:remove -- --expect-db <database name> --apply                  # remove it
//   ... --preview-host <host>   a PREVIEW database (not on this computer): only that exact host name is accepted
//
// It refuses exactly like the two seeds, before connecting: DEMO_MODE=1 must be set; NODE_ENV and VERCEL_ENV must not be "production";
// --expect-db must equal the database name in DATABASE_URL; the database must be on this computer or be the exact --preview-host.
// After connecting: every migration applied, and at most 25 real accounts (more looks like a live site: it refuses).
import pg from "pg";
import { pathToFileURL } from "node:url";
import { assertDemoTarget, assertSafeDatabase, resetDemo } from "./seed-contribution-demo.mjs";
import { assertSafeTarget, reset as resetSample } from "./seed-sample-data.mjs";

/** Both removals, the contribution demo first (it holds the demo accounts' ideas), then the sample data. */
export async function removeDemoData(db) {
  const demo = await resetDemo(db);
  const sample = await resetSample(db);
  return { demo, sample };
}

/** The checks made before connecting (both seeds' rules). Returns the confirmed database name. */
export function assertRemovalTarget({ url, expectDb, previewHost = "", env = process.env }) {
  const name = assertDemoTarget({ url, expectDb, previewHost, env });
  assertSafeTarget({ url, expectDb, previewHost, env });
  return name;
}

async function main(argv) {
  const arg = (k) => { const i = argv.indexOf(k); return i >= 0 ? argv[i + 1] : undefined; };
  const url = process.env.DATABASE_URL;
  const name = assertRemovalTarget({ url, expectDb: arg("--expect-db"), previewHost: arg("--preview-host") || "" });
  if (!argv.includes("--apply")) {
    console.log(`DRY RUN for database "${name}" (nothing was changed): would remove the contribution workflow's demo records and the sample data. Add --apply to remove them.`);
    return;
  }
  const db = new pg.Client({ connectionString: url });
  await db.connect();
  try {
    await assertSafeDatabase(db);
    const { demo, sample } = await removeDemoData(db);
    console.log(`Removed from "${name}": ${demo.ideas} demo ideas, ${demo.form} demo contributions of the current form, ${demo.users} demo users; `
      + `sample data: ${sample.datasets} datasets, ${sample.events} sign-in events, ${sample.attachments} files, ${sample.users} sample users.`);
  } finally {
    await db.end();
  }
}

if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) {
  main(process.argv.slice(2)).catch((e) => { console.error(String(e && e.message ? e.message : e)); process.exit(1); });
}
