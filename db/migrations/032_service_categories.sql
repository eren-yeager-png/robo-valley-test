-- RoboValley migration 032: the Find a Service categories become ONE table (service_categories), so an administrator can add one
-- ("+ Add Category" on Upload Files) without a code change or a deploy. Until now the six categories were a fixed list in the code
-- (src/lib/serviceCategories.ts) and in the CHECK constraint service_datasets_category_check (migration 007).
--   * service_categories: id, slug (unique, made by the server), name (unique ignoring case and surrounding spaces, 2-60 characters),
--     description, the search words (aliases), is_active, sort_order, created_by, created_at, updated_at. The six existing categories
--     are inserted with their slugs, names and search words, exactly as the code had them.
--   * service_datasets.category_id: every dataset points at its category row; filled from the slug in service_datasets.category for
--     every existing row. The slug column stays and is kept equal by a trigger (rv_dataset_category_sync), both ways: code that writes
--     only the slug (the version deployed before this one) and code that writes only category_id both keep working.
--   * service_datasets_category_check (the fixed list) is dropped: the foreign key to service_categories replaces it.
--   * "One live dataset per category" stays exactly as it is: service_datasets_one_active_per_category (migration 007) on the slug,
--     which the trigger keeps equal to category_id.
-- Safe to run more than once. Run AFTER 031. NOT applied automatically. Review, take a fresh backup, then run it yourself, e.g.:
--   node --env-file=.env.local scripts/migrate.mjs --expect-db <database name> --only 032          (dry run)
--   node --env-file=.env.local scripts/migrate.mjs --expect-db <database name> --only 032 --apply
-- Undo: db/rollback/032_down.sql (puts the fixed list back; refuses while a dataset uses a category that is not one of the six).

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
  IF NOT EXISTS (SELECT 1 FROM information_schema.columns WHERE table_schema = current_schema() AND table_name = 'service_datasets' AND column_name = 'category') THEN
    RAISE EXCEPTION 'service_datasets.category is missing: apply migration 007 first. Nothing was changed.';
  END IF;
END $$;

CREATE TABLE IF NOT EXISTS service_categories (
  id          integer      GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
  slug        varchar(60)  NOT NULL,
  name        varchar(60)  NOT NULL,
  description varchar(500) NOT NULL DEFAULT '',
  aliases     text[]       NOT NULL DEFAULT '{}',
  is_active   boolean      NOT NULL DEFAULT true,
  sort_order  integer      NOT NULL DEFAULT 100,
  created_by  bigint       REFERENCES users (id) ON DELETE SET NULL,
  created_at  timestamptz  NOT NULL DEFAULT now(),
  updated_at  timestamptz  NOT NULL DEFAULT now(),
  CONSTRAINT service_categories_slug_uq UNIQUE (slug),
  CONSTRAINT service_categories_slug_ck CHECK (slug ~ '^[a-z0-9]+(-[a-z0-9]+)*$'),
  CONSTRAINT service_categories_name_ck CHECK (char_length(btrim(name)) BETWEEN 2 AND 60 AND name = btrim(name))
);
-- the same name twice is refused by the database itself, whatever the letter case ("business tools" next to "Business Tools")
CREATE UNIQUE INDEX IF NOT EXISTS service_categories_name_uq ON service_categories (lower(name));

-- the six categories the code and migration 007 fixed, with their slugs, names and search words unchanged
INSERT INTO service_categories (slug, name, aliases, sort_order) VALUES
  ('atl-labs', 'ATL Labs', ARRAY['atl', 'atal tinkering', 'tinkering'], 10),
  ('robotics-labs', 'Robotics Labs', ARRAY['robot', 'robotics', 'lab', 'labs'], 20),
  ('stem-labs', 'STEM Labs', ARRAY['stem', 'science', 'lab', 'labs'], 30),
  ('3d-printing-facilities', '3D Printing Facilities', ARRAY['3d', 'printing', 'printer'], 40),
  ('robotics-training-centres', 'Robotics Training Centres', ARRAY['robot', 'training', 'coaching'], 50),
  ('innovation-centres', 'Innovation Centres', ARRAY['innovation'], 60)
ON CONFLICT (slug) DO NOTHING;

-- a new category's slug can be up to 60 characters (the six fit the old 40). Only while the column is narrower: once the trigger
-- below exists, PostgreSQL refuses ALTER COLUMN ... TYPE on a column a trigger names ("cannot alter type of a column used in a trigger
-- definition"), even to the same type, so an unconditional ALTER would make a second run of this file fail.
DO $$
BEGIN
  IF (SELECT character_maximum_length FROM information_schema.columns
       WHERE table_schema = current_schema() AND table_name = 'service_datasets' AND column_name = 'category') < 60 THEN
    ALTER TABLE service_datasets ALTER COLUMN category TYPE varchar(60);
  END IF;
END $$;
ALTER TABLE service_datasets ADD COLUMN IF NOT EXISTS category_id integer;
UPDATE service_datasets d SET category_id = c.id FROM service_categories c WHERE c.slug = d.category AND d.category_id IS DISTINCT FROM c.id;

DO $$
BEGIN
  IF EXISTS (SELECT 1 FROM service_datasets WHERE category_id IS NULL) THEN
    RAISE EXCEPTION 'A dataset has a category that is not one of the six (%). Nothing was changed.',
      (SELECT string_agg(DISTINCT category, ', ') FROM service_datasets WHERE category_id IS NULL);
  END IF;
  IF NOT EXISTS (SELECT 1 FROM pg_constraint WHERE conrelid = 'service_datasets'::regclass AND conname = 'service_datasets_category_fk') THEN
    ALTER TABLE service_datasets ADD CONSTRAINT service_datasets_category_fk FOREIGN KEY (category_id) REFERENCES service_categories (id) ON DELETE RESTRICT;
  END IF;
END $$;
ALTER TABLE service_datasets ALTER COLUMN category_id SET NOT NULL;
CREATE INDEX IF NOT EXISTS service_datasets_category_id_idx ON service_datasets (category_id);

-- the slug and the id always agree: whichever one the code wrote, the other follows; an unknown category is refused
CREATE OR REPLACE FUNCTION rv_dataset_category_sync() RETURNS trigger LANGUAGE plpgsql AS $fn$
DECLARE
  found_id integer;
  found_slug text;
BEGIN
  IF TG_OP = 'UPDATE' AND NEW.category_id IS NOT DISTINCT FROM OLD.category_id AND NEW.category IS DISTINCT FROM OLD.category THEN
    NEW.category_id := NULL; -- only the slug changed: take the id from it
  END IF;
  IF NEW.category_id IS NULL THEN
    SELECT id INTO found_id FROM service_categories WHERE slug = NEW.category;
    IF found_id IS NULL THEN
      RAISE EXCEPTION 'Unknown service category "%".', NEW.category USING ERRCODE = '23503';
    END IF;
    NEW.category_id := found_id;
  ELSE
    SELECT slug INTO found_slug FROM service_categories WHERE id = NEW.category_id;
    IF found_slug IS NULL THEN
      RAISE EXCEPTION 'Unknown service category id %.', NEW.category_id USING ERRCODE = '23503';
    END IF;
    NEW.category := found_slug;
  END IF;
  RETURN NEW;
END
$fn$;

DO $$
BEGIN
  IF NOT EXISTS (SELECT 1 FROM pg_trigger WHERE tgrelid = 'service_datasets'::regclass AND tgname = 'service_datasets_category_sync') THEN
    CREATE TRIGGER service_datasets_category_sync BEFORE INSERT OR UPDATE OF category, category_id ON service_datasets
      FOR EACH ROW EXECUTE FUNCTION rv_dataset_category_sync();
  END IF;
END $$;

-- the fixed list goes: the foreign key above is the rule now (a new category is a row, not a code change)
ALTER TABLE service_datasets DROP CONSTRAINT IF EXISTS service_datasets_category_check;

COMMIT;
