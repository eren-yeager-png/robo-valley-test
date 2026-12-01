-- Undo migration 035: drops portal_checklist and user_roles (the role portals' extra roles, verifications and checklist ticks).
--   node --env-file=.env.local scripts/migrate.mjs --expect-db <database name> --file db/rollback/035_down.sql --apply
-- REFUSES while an administrator's verification decision (a non-demo user_roles row with decided_by set) would be lost, unless
-- rv.allow_role_data_loss = 'yes' is set for the session. Demo rows (is_demo) never block it.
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
  IF to_regclass('user_roles') IS NOT NULL THEN
    EXECUTE 'SELECT count(*) FROM user_roles WHERE decided_by IS NOT NULL AND NOT is_demo' INTO n;
    IF n > 0 AND coalesce(current_setting('rv.allow_role_data_loss', true), '') <> 'yes' THEN
      RAISE EXCEPTION '% role verification(s) decided by an administrator would be lost. Export user_roles first, then SET rv.allow_role_data_loss = ''yes''. Nothing was changed.', n;
    END IF;
  END IF;
END $$;

DROP TABLE IF EXISTS portal_checklist;
DROP TABLE IF EXISTS user_roles;

COMMIT;
