// "Not set up" answers that name the real cause: the migrations THIS database lacks, read from its real schema with the same check
// as Admin > Settings > Database setup and `npm run db:migrate -- --status` (scripts/migration-status.mjs; read only). Used only on the
// failure path of the pages that need newer migrations, by the Admin pages' warning (cached for a minute) and by one check when the
// server starts (src/instrumentation.ts), so a database that is behind the code is said loudly, not discovered page by page.
// Nothing here changes a database, and it never throws: when the schema cannot be read, callers keep their own plain message.
import { migrationStatus, pending } from "../../scripts/migration-status.mjs";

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
 * The text of a NOT_SET_UP answer. `subject` is what is missing with its verb ("Plugins are"). When this database lacks migrations, the
 * text names them; when it lacks none (or its schema cannot be read), the caller's own message is kept unchanged.
 */
export async function notSetUpMessage(db: Db, subject: string, fallback: string): Promise<string> {
  const ids = await missingMigrations(db);
  if (!ids || !ids.length) return fallback;
  return `${subject} not set up on this database yet: ${migrationsPhrase(ids)} ${ids.length === 1 ? "is" : "are"} not applied (Settings > Database setup lists them and how to apply them). Nothing was changed.`;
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

/**
 * The check when the server starts: one line in the server log, loud when migrations are missing. Never throws and never holds up
 * the start for long (a database that does not answer within `timeoutMs` is reported as such).
 */
export async function startupSchemaCheck(db: Db, log: { error: (m: string) => void; info: (m: string) => void } = { error: console.error, info: console.log }, timeoutMs = 8000): Promise<string[] | null> {
  let timer: ReturnType<typeof setTimeout> | undefined;
  const ids = await Promise.race([missingMigrations(db), new Promise<"timeout">((r) => { timer = setTimeout(() => r("timeout"), timeoutMs); })]);
  if (timer) clearTimeout(timer);
  if (ids === "timeout") { log.error(`schema check: the database did not answer within ${timeoutMs / 1000} seconds; its migrations could not be checked.`); return null; }
  if (ids === null) { log.error("schema check: the database structure could not be read; its migrations could not be checked."); return null; }
  if (ids.length) log.error(`schema check: DATABASE BEHIND THE CODE: ${migrationsPhrase(ids)} ${ids.length === 1 ? "is" : "are"} not applied on this database. The features that need them answer "not set up" until they are applied (Admin > Settings > Database setup).`);
  else log.info("schema check: every migration is applied on this database.");
  return ids;
}
