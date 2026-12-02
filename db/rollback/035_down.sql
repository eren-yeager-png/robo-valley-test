-- Undo migration 035: drops users.role_verified_at and users.role_verified_by (Role verification) and their foreign key.
--   node --env-file=.env.local scripts/migrate.mjs --expect-db <database name> --file db/rollback/035_down.sql --apply
-- REFUSES while an administrator's verification (a row with role_verified_by set) would be lost, unless
-- rv.allow_role_data_loss = 'yes' is set for the session. Nothing else is touched.
-- NOT run automatically and not in db/migrations, so the runner can never apply it by accident.
BEGIN;

DO $$
DECLARE
  expected text := nullif(current_setting('rv.expected_db', true), '');
  n bigint := 0;
BEGIN
  IF expected IS NULL THEN
    RAISE EXCEPTION 'rv.expected_db is not set. Run this through the migration runner with --expect-db <database name>. Nothing was changed.';
  END IF;
  IF current_database() <> expected THEN
    RAISE EXCEPTION 'Wrong database: connected to "%" but expected "%". Nothing was changed.', current_database(), expected;
  END IF;
  IF EXISTS (SELECT 1 FROM information_schema.columns WHERE table_schema = current_schema() AND table_name = 'users' AND column_name = 'role_verified_by') THEN
    EXECUTE 'SELECT count(*) FROM users WHERE role_verified_by IS NOT NULL' INTO n;
    IF n > 0 AND coalesce(current_setting('rv.allow_role_data_loss', true), '') <> 'yes' THEN
      RAISE EXCEPTION '% role verification(s) made by an administrator would be lost. Export them first, then SET rv.allow_role_data_loss = ''yes''. Nothing was changed.', n;
    END IF;
  END IF;
END $$;

ALTER TABLE users DROP CONSTRAINT IF EXISTS users_role_verified_by_fk;
ALTER TABLE users DROP COLUMN IF EXISTS role_verified_by;
ALTER TABLE users DROP COLUMN IF EXISTS role_verified_at;

COMMIT;
