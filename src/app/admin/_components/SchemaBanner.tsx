import { SETUP_BANNER } from "../../../../public/cw/js/lists.js";

/**
 * At the top of every admin page while this database lacks migrations the code needs: one short, plain line for the administrator
 * ("Some features aren't set up yet, contact your developer."). No migration numbers and no commands: the developer finds those in
 * the server log (the start-up line names the database and lists what is missing, src/lib/schemaGap.ts) and in docs/migrations.md.
 * The layouts read the list from the database's real schema (missingMigrationsCached, at most once a minute) only to decide whether
 * to show it. Nothing when every migration is applied, or when the schema could not be read (null).
 */
export default function SchemaBanner({ ids }: { ids: string[] | null }) {
  if (!ids || !ids.length) return null;
  return (
    <div className="adm-note setup" role="status" data-schema-banner="">
      <span className="ico" aria-hidden="true">!</span>
      <strong>{SETUP_BANNER}</strong>
    </div>
  );
}
