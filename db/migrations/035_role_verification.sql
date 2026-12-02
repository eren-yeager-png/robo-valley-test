-- RoboValley migration 035: Role verification (the role portals' minimal safety gate). Two new columns on the existing users table,
-- nothing else changes (no table, row or other column is touched):
--   * users.role_verified_at  when an administrator verified the person's role (NULL = not verified yet);
--   * users.role_verified_by  which administrator did it (users.id; ON DELETE SET NULL keeps the date if that account goes).
-- Only the sensitive roles are checked (Teacher, School administrator, Management official, Mentor, Trainer, CSR sponsor, College /
-- industry partner): until an administrator approves them (Admin > Role verification) they see the limited "Your account is being
-- checked" portal, with no student or school data. Every other role needs no check (src/lib/portals/access.ts).
-- Safe to run more than once. Run AFTER 001 (users). NOT applied automatically. Review, take a fresh backup, then run it yourself:
--   node --env-file=.env.local scripts/migrate.mjs --expect-db <database name> --only 035          (dry run)
--   node --env-file=.env.local scripts/migrate.mjs --expect-db <database name> --only 035 --apply
-- Undo: db/rollback/035_down.sql (drops the two columns; refuses while an administrator's verification would be lost, unless
-- rv.allow_role_data_loss is set).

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
  IF to_regclass('users') IS NULL THEN
    RAISE EXCEPTION 'The users table is missing. Nothing was changed.';
  END IF;
END $$;

ALTER TABLE users ADD COLUMN IF NOT EXISTS role_verified_at timestamptz;
ALTER TABLE users ADD COLUMN IF NOT EXISTS role_verified_by bigint;

DO $$
BEGIN
  IF NOT EXISTS (SELECT 1 FROM pg_constraint WHERE conname = 'users_role_verified_by_fk') THEN
    ALTER TABLE users ADD CONSTRAINT users_role_verified_by_fk FOREIGN KEY (role_verified_by) REFERENCES users(id) ON DELETE SET NULL;
  END IF;
END $$;

COMMIT;
