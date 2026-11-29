import Link from "next/link";
import { migrationsPhrase } from "../../../lib/schemaGap";

/**
 * At the top of every admin page while this database lacks migrations the code needs: one slim notice (the same design as SetupNotice)
 * that names them and links to the setup steps, so a database that is behind is seen at once instead of page by page. The layouts
 * read the list from the database's real schema (missingMigrationsCached in src/lib/schemaGap.ts, at most once a minute) and pass it
 * here. Nothing when every migration is applied, or when the schema could not be read (null: Settings > Database setup says that).
 */
export default function SchemaBanner({ ids }: { ids: string[] | null }) {
  if (!ids || !ids.length) return null;
  const one = ids.length === 1;
  return (
    <div className="adm-note setup" role="status" data-schema-banner="">
      <span className="ico" aria-hidden="true">!</span>
      <strong>This database is behind the code: {migrationsPhrase(ids)} {one ? "is" : "are"} not applied</strong>
      <span>The pages that need {one ? "it" : "them"} say &ldquo;not set up&rdquo; until {one ? "it is" : "they are"} applied.</span>
      <Link href="/admin/settings#database-setup">Setup steps</Link>
    </div>
  );
}
