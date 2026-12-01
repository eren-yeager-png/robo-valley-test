-- RoboValley migration 035: the role portals. Two new tables, nothing else changes (no existing table, column or row is touched).
--   * user_roles: the roles a person holds beside users.role (which stays their main role, exactly as today), with the admin's
--     verification of each role: 'pending' (waiting for an administrator), 'documents_requested' (the administrator asked for more
--     documents) or 'verified'. Sensitive roles (Teacher, School administrator, Management official, Mentor, Trainer, CSR sponsor,
--     College / industry partner) see student or school data only once verified. last_used_at remembers the role a person used last
--     (the portal's role switcher). A person's main role may have a row too (once verified, or once they switched roles); a main role
--     WITHOUT a row is treated as pending for a sensitive role and as verified for the others (the code decides, see
--     src/lib/portals/access.ts). is_demo marks rows made by the demo seed (scripts/seed-role-portals-demo.mjs).
--   * portal_checklist: the "Your first month" ticks on a portal's Home, per person and role (item 0-9 = the line in the list).
-- Both reference users(id) ON DELETE CASCADE, so removing an account removes its rows.
-- Safe to run more than once. Run AFTER 001 (users). NOT applied automatically. Review, take a fresh backup, then run it yourself:
--   node --env-file=.env.local scripts/migrate.mjs --expect-db <database name> --only 035          (dry run)
--   node --env-file=.env.local scripts/migrate.mjs --expect-db <database name> --only 035 --apply
-- Undo: db/rollback/035_down.sql (drops the two tables; refuses while a verification decided by an administrator would be lost,
-- unless rv.allow_role_data_loss is set).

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

CREATE TABLE IF NOT EXISTS user_roles (
  user_id      bigint       NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  role         varchar(50)  NOT NULL,
  status       varchar(30)  NOT NULL DEFAULT 'pending',
  requested_at timestamptz  NOT NULL DEFAULT now(),
  decided_at   timestamptz,
  decided_by   bigint       REFERENCES users(id) ON DELETE SET NULL,
  last_used_at timestamptz,
  is_demo      boolean      NOT NULL DEFAULT false,
  CONSTRAINT user_roles_pk PRIMARY KEY (user_id, role),
  CONSTRAINT user_roles_role_ck CHECK (role IN ('ST', 'PA', 'TC', 'SA', 'MG', 'ME', 'TR', 'AR', 'KS', 'FS', 'SP', 'IP')),
  CONSTRAINT user_roles_status_ck CHECK (status IN ('pending', 'documents_requested', 'verified'))
);
-- the Role verification queue reads only the rows that still wait
CREATE INDEX IF NOT EXISTS user_roles_waiting_idx ON user_roles (requested_at) WHERE status <> 'verified';

CREATE TABLE IF NOT EXISTS portal_checklist (
  user_id  bigint      NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  role     varchar(50) NOT NULL,
  item     smallint    NOT NULL,
  done_at  timestamptz NOT NULL DEFAULT now(),
  CONSTRAINT portal_checklist_pk PRIMARY KEY (user_id, role, item),
  CONSTRAINT portal_checklist_item_ck CHECK (item BETWEEN 0 AND 9)
);

COMMIT;
