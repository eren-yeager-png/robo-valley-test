-- RoboValley migration 031: the WordPress plugins' state and what their fields go through (Contribution Portal, Phase C: the plugin
-- registry in use). Additive: two new columns with defaults and one of 030's checks widened under the same name.
--   plugins.wp_state      what the website last reported: 'active' (in its list of plugins), 'inactive' (deactivated: no longer in the
--                         list) or 'deleted' (WordPress reported it deleted). Only the website's sync changes it.
--   plugins.admin_state   the Admin's choice on the Plugins page: 'on', 'disabled' or 'uninstalled'. Only an Admin changes it: the
--                         website's sync never switches back on what an Admin switched off.
--   enabled and uninstalled_at (030) stay and always follow from the two (plugins_effective_ck): a plugin is enabled when it is active
--   in WordPress AND on in the portal, and uninstalled when WordPress deleted it OR an Admin uninstalled it. Rows written before 031
--   get the wp_state that matches what they show, once, when the column is added (normally there are none: the sync needs 031).
--   plugin_fields.state may now also be
--     'hidden'    the plugin is disabled: its field was switched off for members; enabling the plugin switches it back on, unless an
--                 Admin changed the field in between
--     'archived'  the plugin was uninstalled: its field was archived (contributions keep it); installing it again restores it
--   next to 'created' (the field follows its plugin) and 'skipped' (an admin field already had that link code or name: nothing created).
-- Every step checks first, so the file is safe to run more than once. One transaction. Run AFTER 030.
-- NOT applied automatically (the project's guarded runner; take a fresh backup first). Review it, then run it yourself, e.g.:
--   node --env-file=.env.local scripts/migrate.mjs --expect-db <database name> --only 031          (dry run)
--   node --env-file=.env.local scripts/migrate.mjs --expect-db <database name> --only 031 --apply
-- Undo: db/rollback/031_down.sql (refuses while a plugin's field is hidden or archived by its plugin, or an Admin switched a plugin off).
-- Before this migration (030 applied) the application keeps working: the plugin sync and the Plugins page answer "not set up yet"
-- without changing anything.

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
  IF to_regclass('plugin_fields') IS NULL OR to_regclass('plugins') IS NULL THEN
    RAISE EXCEPTION 'Migration 030 is missing (plugins, plugin_fields): apply it first. Nothing was changed.';
  END IF;
END $$;

DO $$
DECLARE
  fresh boolean := NOT EXISTS (SELECT 1 FROM pg_attribute WHERE attrelid = 'plugins'::regclass AND attname = 'wp_state' AND NOT attisdropped);
BEGIN
  ALTER TABLE plugins ADD COLUMN IF NOT EXISTS wp_state varchar(10) NOT NULL DEFAULT 'active';
  ALTER TABLE plugins ADD COLUMN IF NOT EXISTS admin_state varchar(12) NOT NULL DEFAULT 'on';
  IF fresh THEN
    -- only when the column was just added: a row written before 031 shows what WordPress reported (the portal had no Plugins page)
    UPDATE plugins SET wp_state = CASE WHEN uninstalled_at IS NOT NULL THEN 'deleted' WHEN NOT enabled THEN 'inactive' ELSE 'active' END WHERE uninstalled_at IS NOT NULL OR NOT enabled;
  END IF;
  IF NOT EXISTS (SELECT 1 FROM pg_constraint WHERE conrelid = 'plugins'::regclass AND conname = 'plugins_wp_state_ck') THEN
    ALTER TABLE plugins ADD CONSTRAINT plugins_wp_state_ck CHECK (wp_state IN ('active', 'inactive', 'deleted'));
  END IF;
  IF NOT EXISTS (SELECT 1 FROM pg_constraint WHERE conrelid = 'plugins'::regclass AND conname = 'plugins_admin_state_ck') THEN
    ALTER TABLE plugins ADD CONSTRAINT plugins_admin_state_ck CHECK (admin_state IN ('on', 'disabled', 'uninstalled'));
  END IF;
  IF NOT EXISTS (SELECT 1 FROM pg_constraint WHERE conrelid = 'plugins'::regclass AND conname = 'plugins_effective_ck') THEN
    ALTER TABLE plugins ADD CONSTRAINT plugins_effective_ck CHECK (
      enabled = (wp_state = 'active' AND admin_state = 'on')
      AND (uninstalled_at IS NOT NULL) = (wp_state = 'deleted' OR admin_state = 'uninstalled'));
  END IF;
END $$;

DO $$
BEGIN
  IF NOT EXISTS (SELECT 1 FROM pg_constraint WHERE conrelid = 'plugin_fields'::regclass AND conname = 'plugin_fields_state_ck'
                 AND pg_get_constraintdef(oid) LIKE '%''archived''%') THEN
    ALTER TABLE plugin_fields DROP CONSTRAINT IF EXISTS plugin_fields_state_ck;
    ALTER TABLE plugin_fields ADD CONSTRAINT plugin_fields_state_ck CHECK (state IN ('created', 'skipped', 'hidden', 'archived'));
  END IF;
END $$;

COMMENT ON COLUMN plugins.wp_state IS 'What the website last reported: active (in its list), inactive (deactivated) or deleted. Only the website''s sync changes it.';
COMMENT ON COLUMN plugins.admin_state IS 'The Admin''s choice on the Plugins page: on, disabled or uninstalled. The website''s sync never changes it.';
COMMENT ON COLUMN plugin_fields.state IS 'created (follows its plugin), skipped (an admin field had that link code or name), hidden (the plugin is disabled), archived (the plugin was uninstalled).';

COMMIT;
