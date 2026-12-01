-- Undo migration 036. Removes the three sectors 036 adds (healthcare, automotive-mobility, manufacturing-industrial), but ONLY when
-- nothing at all uses any of them:
--   node --env-file=<env file> scripts/migrate.mjs --expect-db <database name> --expect-host <endpoint ID> --file db/rollback/036_down.sql --apply
-- If any of the three is used (a contribution or idea filed under it, a published idea, a robot type, a sector question, a field
-- suggestion, a moderator assignment, a title key), this STOPS with a plain message and changes nothing: contributions are never
-- deleted or detached by this undo. Not in db/migrations, so the runner never applies it by accident.
-- A row is removed only while it still has exactly the values 036 inserts (slug, name, sort_order, is_active, is_demo). A row edited
-- since (renamed, re-ordered, switched off) is the owner's now: it is kept, with a NOTICE.
BEGIN;

DO $$
DECLARE
  expected text := nullif(current_setting('rv.expected_db', true), '');
  slugs text[] := ARRAY['healthcare', 'automotive-mobility', 'manufacturing-industrial'];
  ids integer[];
BEGIN
  IF expected IS NULL THEN
    RAISE EXCEPTION 'rv.expected_db is not set. Run this through the migration runner with --expect-db <database name>. Nothing was changed.';
  END IF;
  IF current_database() <> expected THEN
    RAISE EXCEPTION 'Wrong database: connected to "%" but expected "%". Nothing was changed.', current_database(), expected;
  END IF;
  SELECT coalesce(array_agg(id), '{}') INTO ids FROM sectors WHERE slug = ANY (slugs);
  IF EXISTS (SELECT 1 FROM contribution_scopes WHERE sector_id = ANY (ids)) THEN
    RAISE EXCEPTION 'One of the sectors 036 added has contributions, so it was not removed. Nothing was changed.';
  END IF;
  -- the tables of migrations after 012 (plugin_fields is dropped again by 033): checked only where they exist. Each check is its own
  -- statement inside the IF on to_regclass, because PL/pgSQL plans a statement only when it runs; the same check in one condition
  -- (to_regclass ... AND EXISTS ...) would be planned whole and fail where the table is missing.
  IF to_regclass('public.contribution_title_keys') IS NOT NULL THEN
    IF EXISTS (SELECT 1 FROM contribution_title_keys WHERE sector_id = ANY (ids)) THEN
      RAISE EXCEPTION 'One of the sectors 036 added has contribution title keys, so it was not removed. Nothing was changed.';
    END IF;
  END IF;
  IF to_regclass('public.sector_robot_types') IS NOT NULL THEN
    IF EXISTS (SELECT 1 FROM sector_robot_types WHERE sector_id = ANY (ids)) THEN
      RAISE EXCEPTION 'One of the sectors 036 added has robot types, so it was not removed. Nothing was changed.';
    END IF;
  END IF;
  IF to_regclass('public.sector_questions') IS NOT NULL THEN
    IF EXISTS (SELECT 1 FROM sector_questions WHERE sector_id = ANY (ids)) THEN
      RAISE EXCEPTION 'One of the sectors 036 added has sector questions, so it was not removed. Nothing was changed.';
    END IF;
  END IF;
  IF to_regclass('public.plugin_fields') IS NOT NULL THEN
    IF EXISTS (SELECT 1 FROM plugin_fields WHERE sector_id = ANY (ids)) THEN
      RAISE EXCEPTION 'One of the sectors 036 added has plugin fields (030 to 032), so it was not removed. Nothing was changed.';
    END IF;
  END IF;
  IF to_regclass('public.field_suggestions') IS NOT NULL THEN
    IF EXISTS (SELECT 1 FROM field_suggestions WHERE sector_id = ANY (ids)) THEN
      RAISE EXCEPTION 'One of the sectors 036 added has field suggestions, so it was not removed. Nothing was changed.';
    END IF;
  END IF;
  IF to_regclass('public.moderator_sectors') IS NOT NULL THEN
    IF EXISTS (SELECT 1 FROM moderator_sectors WHERE sector_id = ANY (ids)) THEN
      RAISE EXCEPTION 'One of the sectors 036 added has moderators assigned, so it was not removed. Nothing was changed.';
    END IF;
  END IF;
  IF to_regclass('public.cw_contributions') IS NOT NULL THEN
    IF EXISTS (SELECT 1 FROM cw_contributions WHERE original->>'sector' = ANY (slugs) OR proposed->>'sector' = ANY (slugs)) THEN
      RAISE EXCEPTION 'One of the sectors 036 added has ideas in the contribution workflow, so it was not removed. Nothing was changed.';
    END IF;
  END IF;
  IF to_regclass('public.cw_public_contributions') IS NOT NULL THEN
    IF EXISTS (SELECT 1 FROM cw_public_contributions WHERE sector_slug = ANY (slugs)) THEN
      RAISE EXCEPTION 'One of the sectors 036 added has published ideas, so it was not removed. Nothing was changed.';
    END IF;
  END IF;
END $$;

DO $$
DECLARE
  r record;
BEGIN
  FOR r IN SELECT id, slug FROM sectors WHERE slug IN ('healthcare', 'automotive-mobility', 'manufacturing-industrial') LOOP
    IF EXISTS (SELECT 1 FROM sectors s WHERE s.id = r.id AND s.is_active AND NOT s.is_demo AND (s.slug, s.name, s.sort_order) IN (
         ('automotive-mobility', 'Automotive & Mobility', 20), ('healthcare', 'Healthcare', 30), ('manufacturing-industrial', 'Manufacturing & Industrial', 40))) THEN
      DELETE FROM sectors WHERE id = r.id;
    ELSE
      RAISE NOTICE 'The sector % was kept: it was changed after migration 036 added it.', r.slug;
    END IF;
  END LOOP;
END $$;

COMMIT;
