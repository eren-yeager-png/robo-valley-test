// The migrations THIS database lacks, read from its real schema with the same check as `npm run db:migrate -- --status`
// (scripts/migration-status.mjs; read only). The cause goes to the SERVER LOG, where the developer looks (one line when the server
// starts, src/instrumentation.ts, and one line on each "not set up" answer); an administrator sees plain words only: the Admin
// pages' banner ("Some features aren't set up yet, contact your developer.", cached for a minute) and "<feature> not set up yet.
// Contact your developer." on the page that needs it. How to apply migrations: docs/migrations.md.
// Nothing here changes a database, and it never throws: when the schema cannot be read, callers keep their own plain message.
import { migrationStatus, pending } from "../../scripts/migration-status.mjs";
import { notSetUpYet } from "../../public/cw/js/lists.js";

type Db = { query: (sql: string, params?: unknown[]) => Promise<{ rows: any[] }> };

/** The migrations this database lacks (missing or partly applied), in order, e.g. ["030", "031"]; null when the schema cannot be read. */
export async function missingMigrations(db: Db): Promise<string[] | null> {
  try {
    return (pending(await migrationStatus((sql: string) => db.query(sql))) as { id: string }[]).map((m) => m.id);
  } catch {
    return null;
  }
}

/** "migration 031", "migrations 030 and 031", "migrations 011 to 031", "migrations 012, 020 and 027 to 031". */
export function migrationsPhrase(ids: string[]): string {
  const nums = [...new Set(ids)].map(Number).filter((n) => Number.isInteger(n) && n > 0).sort((a, b) => a - b);
  if (!nums.length) return "";
  const id = (n: number) => String(n).padStart(3, "0");
  const runs: string[] = [];
  for (let i = 0; i < nums.length; ) {
    let j = i;
    while (j + 1 < nums.length && nums[j + 1] === nums[j] + 1) j++;
    if (j === i) runs.push(id(nums[i]));
    else if (j === i + 1) runs.push(id(nums[i]), id(nums[j]));
    else runs.push(`${id(nums[i])} to ${id(nums[j])}`);
    i = j + 1;
  }
  const list = runs.length === 1 ? runs[0] : `${runs.slice(0, -1).join(", ")} and ${runs[runs.length - 1]}`;
  return `${nums.length === 1 ? "migration" : "migrations"} ${list}`;
}

/**
 * The text of a NOT_SET_UP answer, in plain words for the administrator: "<subject> not set up yet. Contact your developer."
 * (`subject` is what is missing with its verb, "Plugins are"). The migrations this database lacks go to the server log, one line.
 */
export async function notSetUpMessage(db: Db, subject: string, log: (m: string) => void = console.error): Promise<string> {
  const ids = await missingMigrations(db);
  const what = subject.replace(/ (is|are)$/, "");
  log(ids === null ? `not set up: ${what}; the database structure could not be read`
    : ids.length ? `not set up: ${what}; this database lacks ${migrationsPhrase(ids)} (docs/migrations.md)`
      : `not set up: ${what}; every migration is applied, so a table this page reads is missing or was changed by hand (docs/migrations.md)`);
  return notSetUpYet(subject);
}

// The Admin pages' warning reads this on every page view: one schema read a minute per server instance is plenty.
let cache: { at: number; ids: string[] | null } | null = null;
const CACHE_MS = 60_000;
/** missingMigrations, remembered for a minute (per server instance). */
export async function missingMigrationsCached(db: Db, now: number = Date.now()): Promise<string[] | null> {
  if (cache && now - cache.at < CACHE_MS) return cache.ids;
  const ids = await missingMigrations(db);
  cache = { at: now, ids };
  return ids;
}
/** For tests: forget the remembered answer. */
export const __resetSchemaGapCache = () => { cache = null; };

/** "ep-cool-darkness-123456" from a Neon host ("ep-cool-darkness-123456-pooler.c-2.us-east-2.aws.neon.tech"); "" for any other host. */
export function neonEndpoint(host: string): string {
  const m = /^(ep-[a-z0-9]+(?:-[a-z0-9]+)*?)(?:-pooler)?\.(?:[a-z0-9-]+\.)*neon\.tech$/i.exec(host);
  return m ? m[1].toLowerCase() : "";
}

/**
 * Which database this server talks to, for the server log: the database name and host from DATABASE_URL (never the password), with
 * the Neon endpoint id when it is a Neon host (Neon Console > Branches: each branch's compute shows its endpoint id, so this names the
 * branch), the schema when it is not "public", and the deployment (VERCEL_ENV, the git branch and commit Vercel built).
 */
export function databaseIdentity(env: NodeJS.ProcessEnv = process.env, schema = ""): string {
  let name = "", host = "", port = "";
  try {
    const u = new URL(String(env.DATABASE_URL ?? ""));
    name = decodeURIComponent(u.pathname.replace(/^\//, "")); host = u.hostname; port = u.port;
  } catch { /* no address: said below */ }
  const ep = neonEndpoint(host);
  const where = ep ? `Neon endpoint ${ep}` : host ? `host ${host}${port ? `:${port}` : ""}` : "an address that could not be read";
  const deploy = [env.VERCEL_ENV ? `Vercel ${env.VERCEL_ENV}` : "", env.VERCEL_GIT_COMMIT_REF ? `git branch ${env.VERCEL_GIT_COMMIT_REF}` : "",
    env.VERCEL_GIT_COMMIT_SHA ? `commit ${env.VERCEL_GIT_COMMIT_SHA.slice(0, 7)}` : ""].filter(Boolean).join(", ");
  return `database "${name || "?"}"${schema && schema !== "public" ? ` (schema "${schema}")` : ""} on ${where}${deploy ? ` (${deploy})` : ""}`;
}

/**
 * The check when the server starts: ONE line in the server log that names the database (databaseIdentity) and either says every
 * migration is applied or lists each missing one with its title, loudly ("DATABASE BEHIND THE CODE"). Never throws and never holds up
 * the start for long (a database that does not answer within `timeoutMs` is reported as such). Search the log for "schema check".
 */
export async function startupSchemaCheck(db: Db, log: { error: (m: string) => void; info: (m: string) => void } = { error: console.error, info: console.log }, timeoutMs = 8000, env: NodeJS.ProcessEnv = process.env): Promise<string[] | null> {
  let timer: ReturnType<typeof setTimeout> | undefined;
  const read = async () => {
    const rows = (pending(await migrationStatus((sql: string) => db.query(sql))) as { id: string; title: string }[]);
    let schema = "";
    try { schema = String((await db.query("SELECT current_schema() AS s")).rows[0]?.s ?? ""); } catch { /* the name alone */ }
    return { rows, schema };
  };
  const got = await Promise.race([read().catch(() => null), new Promise<"timeout">((r) => { timer = setTimeout(() => r("timeout"), timeoutMs); })]);
  if (timer) clearTimeout(timer);
  const who = databaseIdentity(env, got && got !== "timeout" ? got.schema : "");
  if (got === "timeout") { log.error(`schema check: ${who}: the database did not answer within ${timeoutMs / 1000} seconds; its migrations could not be checked.`); return null; }
  if (got === null) { log.error(`schema check: ${who}: the database structure could not be read; its migrations could not be checked.`); return null; }
  const ids = got.rows.map((m) => m.id);
  if (ids.length) {
    log.error(`schema check: DATABASE BEHIND THE CODE: ${who} lacks ${ids.length === 1 ? "1 migration" : `${ids.length} migrations`} (${migrationsPhrase(ids)}): `
      + `${got.rows.map((m) => `${m.id} ${m.title}`).join(", ")}. The features that need them answer "not set up" until they are applied (docs/migrations.md).`);
  } else log.info(`schema check: every migration is applied on ${who}.`);
  return ids;
}
