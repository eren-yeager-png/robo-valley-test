-- Undo migration 032: the six Find a Service categories go back to the fixed list in the CHECK constraint
-- service_datasets_category_check (migration 007), and service_categories, service_datasets.category_id and the sync trigger go.
--   node --env-file=.env.local scripts/migrate.mjs --expect-db <database name> --file db/rollback/032_down.sql --apply
-- REFUSES while a dataset uses a category that is not one of the six (a category an administrator added): its data would have no
-- category any more. Move or remove those datasets first.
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
  SELECT count(*) INTO n FROM service_datasets
   WHERE category NOT IN ('atl-labs', 'robotics-labs', 'stem-labs', '3d-printing-facilities', 'robotics-training-centres', 'innovation-centres');
  IF n > 0 THEN
    RAISE EXCEPTION '% dataset(s) use a category that is not one of the six. Move or remove them first. Nothing was changed.', n;
  END IF;
  -- like the other rollbacks: what people made is never dropped silently (a category an administrator added, even without data)
  IF to_regclass('service_categories') IS NOT NULL THEN
    EXECUTE $q$SELECT count(*) FROM service_categories
      WHERE slug NOT IN ('atl-labs', 'robotics-labs', 'stem-labs', '3d-printing-facilities', 'robotics-training-centres', 'innovation-centres')$q$ INTO n;
    IF n > 0 THEN
      RAISE EXCEPTION '% categor(y/ies) an administrator added still exist. Remove them first if they must go. Nothing was changed.', n;
    END IF;
  END IF;
END $$;

DROP TRIGGER IF EXISTS service_datasets_category_sync ON service_datasets;
DROP FUNCTION IF EXISTS rv_dataset_category_sync();
ALTER TABLE service_datasets DROP CONSTRAINT IF EXISTS service_datasets_category_fk;
DROP INDEX IF EXISTS service_datasets_category_id_idx;
ALTER TABLE service_datasets DROP COLUMN IF EXISTS category_id;
ALTER TABLE service_datasets ALTER COLUMN category TYPE varchar(40);
DO $$
BEGIN
  IF NOT EXISTS (SELECT 1 FROM pg_constraint WHERE conrelid = 'service_datasets'::regclass AND conname = 'service_datasets_category_check') THEN
    ALTER TABLE service_datasets ADD CONSTRAINT service_datasets_category_check
      CHECK (category IN ('atl-labs', 'robotics-labs', 'stem-labs', '3d-printing-facilities', 'robotics-training-centres', 'innovation-centres'));
  END IF;
END $$;
DROP TABLE IF EXISTS service_categories;

COMMIT;
