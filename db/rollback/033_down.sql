-- Undo migration 033: the plugin registry's STRUCTURE comes back exactly as migrations 030 and 031 made it (tables plugins and
-- plugin_fields with their states, sector_robot_types.plugin_key with its foreign key and index, the keep-plugin trigger and function,
-- and the field source rule that knows 'plugin'). The ROWS do not come back by themselves: load them from the export taken before 033
-- (psql "$DATABASE_URL" -f plugins-backup.sql), then set source = 'plugin' and plugin_key again on the fields that were a plugin's.
--   node --env-file=.env.local scripts/migrate.mjs --expect-db <database name> --file db/rollback/033_down.sql --apply
-- NOT run automatically and not in db/migrations, so the runner can never apply it by accident.
BEGIN;

DO $$
DECLARE
  expected text := nullif(current_setting('rv.expected_db', true), '');
BEGIN
  IF expected IS NULL THEN
    RAISE EXCEPTION 'rv.expected_db is not set. Run this through the migration runner with --expect-db <database name>. Nothing was changed.';
  END IF;
  IF current_database() <> expected THEN
    RAISE EXCEPTION 'Wrong database: connected to "%" but expected "%". Nothing was changed.', current_database(), expected;
  END IF;
END $$;

CREATE TABLE IF NOT EXISTS plugins (
  id             integer      GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
  plugin_key     varchar(60)  NOT NULL,
  name           varchar(100) NOT NULL,
  version        varchar(30)  NOT NULL DEFAULT '',
  description    varchar(500) NOT NULL DEFAULT '',
  enabled        boolean      NOT NULL DEFAULT true,
  installed_at   timestamptz  NOT NULL DEFAULT now(),
  updated_at     timestamptz  NOT NULL DEFAULT now(),
  uninstalled_at timestamptz,
  wp_state       varchar(10)  NOT NULL DEFAULT 'active',
  admin_state    varchar(12)  NOT NULL DEFAULT 'on',
  CONSTRAINT plugins_key_uq UNIQUE (plugin_key),
  CONSTRAINT plugins_key_ck CHECK (plugin_key ~ '^[a-z0-9]+([_-][a-z0-9]+)*$'),
  CONSTRAINT plugins_name_ck CHECK (char_length(btrim(name)) BETWEEN 1 AND 100),
  CONSTRAINT plugins_state_ck CHECK (uninstalled_at IS NULL OR NOT enabled),
  CONSTRAINT plugins_wp_state_ck CHECK (wp_state IN ('active', 'inactive', 'deleted')),
  CONSTRAINT plugins_admin_state_ck CHECK (admin_state IN ('on', 'disabled', 'uninstalled')),
  CONSTRAINT plugins_effective_ck CHECK (
    enabled = (wp_state = 'active' AND admin_state = 'on')
    AND (uninstalled_at IS NOT NULL) = (wp_state = 'deleted' OR admin_state = 'uninstalled'))
);

CREATE TABLE IF NOT EXISTS plugin_fields (
  id            integer      GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
  plugin_key    varchar(60)  NOT NULL REFERENCES plugins (plugin_key) ON DELETE RESTRICT,
  sector_id     integer      NOT NULL REFERENCES sectors (id) ON DELETE RESTRICT,
  field_slug    varchar(60)  NOT NULL,
  field_name    varchar(80)  NOT NULL,
  description   varchar(500) NOT NULL DEFAULT '',
  field_id      integer      REFERENCES sector_robot_types (id) ON DELETE SET NULL,
  state         varchar(10)  NOT NULL DEFAULT 'created',
  note          varchar(300),
  registered_at timestamptz  NOT NULL DEFAULT now(),
  updated_at    timestamptz  NOT NULL DEFAULT now(),
  CONSTRAINT plugin_fields_uq UNIQUE (plugin_key, sector_id, field_slug),
  CONSTRAINT plugin_fields_slug_ck CHECK (field_slug ~ '^[a-z0-9]+(-[a-z0-9]+)*$'),
  CONSTRAINT plugin_fields_name_ck CHECK (char_length(btrim(field_name)) BETWEEN 2 AND 80),
  CONSTRAINT plugin_fields_state_ck CHECK (state IN ('created', 'skipped', 'hidden', 'archived'))
);
CREATE INDEX IF NOT EXISTS plugin_fields_field_idx ON plugin_fields (field_id) WHERE field_id IS NOT NULL;

ALTER TABLE sector_robot_types ADD COLUMN IF NOT EXISTS plugin_key varchar(60);
DO $$
BEGIN
  IF NOT EXISTS (SELECT 1 FROM pg_constraint WHERE conrelid = 'sector_robot_types'::regclass AND conname = 'sector_robot_types_plugin_fk') THEN
    ALTER TABLE sector_robot_types ADD CONSTRAINT sector_robot_types_plugin_fk FOREIGN KEY (plugin_key) REFERENCES plugins (plugin_key) ON DELETE RESTRICT;
  END IF;
END $$;
CREATE INDEX IF NOT EXISTS sector_robot_types_plugin_idx ON sector_robot_types (plugin_key) WHERE plugin_key IS NOT NULL;
ALTER TABLE sector_robot_types DROP CONSTRAINT IF EXISTS sector_robot_types_source_ck;
ALTER TABLE sector_robot_types ADD CONSTRAINT sector_robot_types_source_ck CHECK (source IN ('admin', 'member', 'plugin') AND (plugin_key IS NULL) = (source <> 'plugin'));

CREATE OR REPLACE FUNCTION rv_field_keep_plugin() RETURNS trigger LANGUAGE plpgsql AS $fn$
BEGIN
  IF OLD.source = 'plugin' THEN
    RAISE EXCEPTION 'rv_field_keep_plugin: field % is managed by the plugin "%" and is never deleted (hide or archive it instead)', OLD.id, OLD.plugin_key
      USING ERRCODE = 'check_violation';
  END IF;
  RETURN OLD;
END
$fn$;
DO $$
BEGIN
  IF NOT EXISTS (SELECT 1 FROM pg_trigger WHERE tgrelid = 'sector_robot_types'::regclass AND tgname = 'sector_robot_types_keep_plugin') THEN
    CREATE TRIGGER sector_robot_types_keep_plugin BEFORE DELETE ON sector_robot_types FOR EACH ROW EXECUTE FUNCTION rv_field_keep_plugin();
  END IF;
END $$;

COMMIT;
