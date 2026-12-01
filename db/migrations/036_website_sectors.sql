-- RoboValley migration 036: the website's other sector pages become sectors of the Contribute form
-- (Healthcare, Automotive & Mobility, Manufacturing & Industrial).
-- Sector fix, Part A. Additive only: THREE rows in `sectors`, each inserted only when its slug is missing. Nothing is dropped, renamed or
-- rewritten, and no existing row is changed (a sector an administrator switched off stays off). Safe to run more than once.
-- Run AFTER 001-034 (it needs the sectors table from 012 and its unique-name index from 016). 035 is reserved for the role portals
-- work: 036 neither needs it nor touches anything it adds. NOT applied automatically. Review, take a fresh backup, then:
--   node --env-file=<env file> scripts/migrate.mjs --expect-db <database name> --only 036                                    (dry run)
--   node --env-file=<env file> scripts/migrate.mjs --expect-db <database name> --expect-host <endpoint ID> --only 036 --apply
-- Undo: db/rollback/036_down.sql (removes these sectors only while nothing at all uses them).
--
-- WHY. Each sector page's "Contribute to this sector" button sends the page's own slug (?sector=healthcare). The Contribute form lists
-- only the open sectors of this table (is_active AND NOT is_demo). Until now the only one was agriculture-dairy (016), so the button of
-- every other sector page led to "The sector in the link you followed is not open for contributions right now", with a list holding
-- Agriculture & Dairy alone. These three are the other sector pages of the website's sector bar (Robots by Sector): the slugs are the
-- pages' own slugs (what their buttons send), and the names are the bar's.
--   * sort_order: alphabetical after Agriculture & Dairy (10), whose row is not touched.
--   * No robot types and no sector questions: the form does not need them. It asks "Which robot is it about?" only for a sector that
--     has robot types, and sector questions are optional. Administrators add both in Sector forms when they want.
--   * It also counts as the marker that 036 is applied: scripts/migration-status.mjs checks that the three sectors exist.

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
END $$;

INSERT INTO sectors (slug, name, sort_order, is_active, is_demo)
VALUES ('automotive-mobility', 'Automotive & Mobility', 20, true, false),
       ('healthcare', 'Healthcare', 30, true, false),
       ('manufacturing-industrial', 'Manufacturing & Industrial', 40, true, false)
ON CONFLICT (slug) DO NOTHING;

COMMIT;
