// When a server instance starts: one line in the server log saying whether this database has every migration the code expects
// (src/lib/schemaGap.ts, read only). A database that is behind is logged loudly ("DATABASE BEHIND THE CODE: ..."), never fatal: the
// pages that need the missing migrations answer "not set up" by themselves, and everything else keeps working. The check never holds
// up the start, and it is skipped while the app is being built (no database is queried during a build).
export async function register() {
  if (process.env.NEXT_RUNTIME !== "nodejs" || process.env.NEXT_PHASE === "phase-production-build") return;
  try {
    const [{ pool }, { startupSchemaCheck }] = await Promise.all([import("./lib/db"), import("./lib/schemaGap")]);
    void startupSchemaCheck(pool as never);
  } catch {
    console.error("schema check: skipped (the database settings could not be loaded)");
  }
}
