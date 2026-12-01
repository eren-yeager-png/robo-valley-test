-- Undo migration 034: the Student Dashboard's tables go (school_kits, projects, project_steps, student_project_progress,
-- student_mentors, clubs, club_members, club_activities, competitions, competition_entries, certificates, portfolio_items).
--   node --env-file=.env.local scripts/migrate.mjs --expect-db <database name> --file db/rollback/034_down.sql --apply
-- REFUSES while any of them holds a real (non-sample) record: a project, kit, mentor assignment, club, competition, certificate or
-- portfolio item without is_demo, or a student's progress, membership or entry on one of those. Export or remove them first.
-- Sample rows (is_demo, from scripts/seed-student-demo.mjs) do not block it. Nothing else in the database is touched.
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
  -- what people made is never dropped silently (the same rule as the other rollbacks)
  IF to_regclass('projects') IS NOT NULL THEN
    EXECUTE $q$
      SELECT (SELECT count(*) FROM school_kits WHERE NOT is_demo)
           + (SELECT count(*) FROM projects WHERE NOT is_demo)
           + (SELECT count(*) FROM student_mentors WHERE NOT is_demo)
           + (SELECT count(*) FROM clubs WHERE NOT is_demo)
           + (SELECT count(*) FROM competitions WHERE NOT is_demo)
           + (SELECT count(*) FROM certificates WHERE NOT is_demo)
           + (SELECT count(*) FROM portfolio_items WHERE NOT is_demo)$q$ INTO n;
    IF n > 0 THEN
      RAISE EXCEPTION '% real record(s) are in the Student Dashboard tables (projects, kits, mentors, clubs, competitions, certificates or portfolio items). Export or remove them first if they must go. Nothing was changed.', n;
    END IF;
  END IF;
END $$;

DROP TABLE IF EXISTS portfolio_items;
DROP TABLE IF EXISTS certificates;
DROP TABLE IF EXISTS competition_entries;
DROP TABLE IF EXISTS competitions;
DROP TABLE IF EXISTS club_activities;
DROP TABLE IF EXISTS club_members;
DROP TABLE IF EXISTS clubs;
DROP TABLE IF EXISTS student_mentors;
DROP TABLE IF EXISTS student_project_progress;
DROP TABLE IF EXISTS project_steps;
DROP TABLE IF EXISTS projects;
DROP TABLE IF EXISTS school_kits;

COMMIT;
