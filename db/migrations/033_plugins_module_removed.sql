-- RoboValley migration 033: the admin Plugins module is removed (the /admin/plugins page, its API and the WordPress plugins' state
-- reporting are gone from the code). Our own RoboValley WordPress plugin stays; only what existed for the Plugins page goes.
--   1. Fields a WordPress plugin added become NORMAL fields: source 'admin'. Their name, slug, description, icon, status (active,
--      hidden or archived, as they are now), contributions and Contribute buttons stay exactly as they are.
--   2. Then the plugin registry is dropped: the tables plugins and plugin_fields (with the states of migration 031), the link from a
--      field to its plugin (sector_robot_types.plugin_key, its foreign key and index), and the rule that a plugin's field could never be
--      deleted (trigger sector_robot_types_keep_plugin, function rv_field_keep_plugin). The field source rule
--      (sector_robot_types_source_ck) allows 'admin' and 'member' only.
--   Nothing else of migration 030 changes (field statuses, suggested fields, moderator sectors, the audit log and its history,
--   including its past plugin lines, which stay as written: the log is append-only).
-- EXPORT THE TWO TABLES FIRST (they are dropped; the export is kept out of the repository), e.g. from the scripts folder:
--   docker run --rm -e DATABASE_URL postgres:16-alpine sh -c 'pg_dump --data-only -t plugins -t plugin_fields "$DATABASE_URL"' > plugins-backup.sql
-- APPLY IT ONLY ONCE THE CODE WITHOUT THE PLUGINS MODULE IS LIVE. The version before it still reads sector_robot_types.plugin_key
-- and the plugin tables: on a database without them its Sector Forms and Moderation lose field status, description and icon, and its
-- admin pages show "Some features aren't set up yet". The code after it works with and without this migration.
-- Safe to run more than once. Run AFTER 031. NOT applied automatically. Review, take a fresh backup, then run it yourself, e.g.:
--   node --env-file=.env.local scripts/migrate.mjs --expect-db <database name> --only 033          (dry run)
--   node --env-file=.env.local scripts/migrate.mjs --expect-db <database name> --only 033 --apply
-- Undo: db/rollback/033_down.sql (the empty structure comes back; the rows from the export).

BEGIN;

DO $$
DECLARE
  expected text := nullif(current_setting('rv.expected_db', true), '');
BEGIN
  IF expected IS NULL THEN
    RAISE EXCEPTION 'rv.expected_db is not set. Run this through the migration runner with --expect-db <database name> so the target database is confirmed. Nothing was changed.';
  END IF;
  IF current_database() <> expected THEN
    RAISE EXCEPTION 'Wrong database: connected to "%" but expected "%". Nothing was changed.', current_database(), expected;
  END IF;
  IF NOT EXISTS (SELECT 1 FROM information_schema.columns WHERE table_schema = current_schema() AND table_name = 'sector_robot_types' AND column_name = 'source') THEN
    RAISE EXCEPTION 'sector_robot_types.source is missing: apply migrations 030 and 031 first. Nothing was changed.';
  END IF;
END $$;

-- 1. the fields a plugin added become normal fields (first, while the old rule still ties source 'plugin' to plugin_key). The Audit
--    Log keeps one line per converted field (which plugin added it, its state there), so the history stays readable once those tables are gone.
ALTER TABLE sector_robot_types DROP CONSTRAINT IF EXISTS sector_robot_types_source_ck;
DO $$
BEGIN
  IF EXISTS (SELECT 1 FROM information_schema.columns WHERE table_schema = current_schema() AND table_name = 'sector_robot_types' AND column_name = 'plugin_key') THEN
    IF to_regclass('audit_log') IS NOT NULL AND to_regclass('plugins') IS NOT NULL AND to_regclass('plugin_fields') IS NOT NULL THEN
      EXECUTE $q$
        INSERT INTO audit_log (actor_role, action, target_type, target_id, meta)
        SELECT 'system', 'migrated', 'field', r.id,
               jsonb_build_object('backfill', '033', 'name', r.name, 'sector', s.slug, 'plugin', r.plugin_key, 'pluginName', coalesce(p.name, ''),
                                  'pluginState', coalesce(pf.state, ''), 'status', r.status,
                                  'note', format('"%s" was added by the plugin %s; it is now a normal field (the Plugins module was removed).',
                                                 r.name, coalesce(p.name, r.plugin_key)))
          FROM sector_robot_types r
          JOIN sectors s ON s.id = r.sector_id
          LEFT JOIN plugins p ON p.plugin_key = r.plugin_key
          LEFT JOIN plugin_fields pf ON pf.field_id = r.id AND pf.plugin_key = r.plugin_key
         WHERE r.source = 'plugin' OR r.plugin_key IS NOT NULL
         ORDER BY r.id$q$;
    END IF;
    UPDATE sector_robot_types SET source = 'admin', plugin_key = NULL WHERE source = 'plugin' OR plugin_key IS NOT NULL;
  ELSE
    UPDATE sector_robot_types SET source = 'admin' WHERE source = 'plugin';
  END IF;
END $$;

-- 2. the plugin registry and the plugin link go
DROP TRIGGER IF EXISTS sector_robot_types_keep_plugin ON sector_robot_types;
DROP FUNCTION IF EXISTS rv_field_keep_plugin();
DROP TABLE IF EXISTS plugin_fields;
ALTER TABLE sector_robot_types DROP CONSTRAINT IF EXISTS sector_robot_types_plugin_fk;
DROP INDEX IF EXISTS sector_robot_types_plugin_idx;
ALTER TABLE sector_robot_types DROP COLUMN IF EXISTS plugin_key;
DROP TABLE IF EXISTS plugins;

-- the field source rule, without 'plugin'
ALTER TABLE sector_robot_types ADD CONSTRAINT sector_robot_types_source_ck CHECK (source IN ('admin', 'member'));

COMMIT;
