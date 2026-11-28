-- Undo migration 031: removes plugins.wp_state and plugins.admin_state (and their checks) and puts back 030's narrower check of
-- plugin_fields.state (created or skipped only).
--   node --env-file=.env.local scripts/migrate.mjs --expect-db <database name> --file db/rollback/031_down.sql --apply
-- REFUSES, and changes nothing, while a plugin's field is hidden or archived by its plugin (030's check would not allow that row) or
-- an Admin switched a plugin off on the Plugins page (that choice would be lost). Enable or reinstall those plugins first (or decide
-- with the owner what happens to those fields).
-- NOT run automatically and not in db/migrations, so the runner can never apply it by accident.
BEGIN;

DO $$
DECLARE
  expected text := nullif(current_setting('rv.expected_db', true), '');
  n bigint;
BEGIN
  IF expected IS NULL THEN
    RAISE EXCEPTION 'rv.expected_db is not set. Run this through the migration runner with --expect-db <database name>. Nothing was changed.';
  END IF;
  IF current_database() <> expected THEN
    RAISE EXCEPTION 'Wrong database: connected to "%" but expected "%". Nothing was changed.', current_database(), expected;
  END IF;
  IF to_regclass('plugin_fields') IS NULL THEN
    RETURN; -- 030 is not there either: nothing to undo
  END IF;
  EXECUTE 'SELECT count(*) FROM plugin_fields WHERE state IN (''hidden'', ''archived'')' INTO n;
  IF n > 0 THEN
    RAISE EXCEPTION '% plugin field(s) are hidden or archived by their plugin. 030''s check would not allow them. Nothing was changed.', n;
  END IF;
  IF EXISTS (SELECT 1 FROM pg_attribute WHERE attrelid = 'plugins'::regclass AND attname = 'admin_state' AND NOT attisdropped) THEN
    EXECUTE 'SELECT count(*) FROM plugins WHERE admin_state <> ''on''' INTO n;
    IF n > 0 THEN
      RAISE EXCEPTION '% plugin(s) were switched off by an Admin on the Plugins page; undoing 031 would lose that. Nothing was changed.', n;
    END IF;
  END IF;
  ALTER TABLE plugins DROP CONSTRAINT IF EXISTS plugins_effective_ck;
  ALTER TABLE plugins DROP CONSTRAINT IF EXISTS plugins_admin_state_ck;
  ALTER TABLE plugins DROP CONSTRAINT IF EXISTS plugins_wp_state_ck;
  ALTER TABLE plugins DROP COLUMN IF EXISTS admin_state;
  ALTER TABLE plugins DROP COLUMN IF EXISTS wp_state;
  ALTER TABLE plugin_fields DROP CONSTRAINT IF EXISTS plugin_fields_state_ck;
  ALTER TABLE plugin_fields ADD CONSTRAINT plugin_fields_state_ck CHECK (state IN ('created', 'skipped'));
END $$;

COMMIT;
