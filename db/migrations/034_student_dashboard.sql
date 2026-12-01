-- RoboValley migration 034: the Student Dashboard's own records. Until now Projects, Mentors, Clubs & teams, Competitions and
-- Portfolio & certificates had nothing behind them (no table, no module). This adds the smallest set of tables those pages read, and
-- reuses what exists instead of copying it:
--   * students, mentors and teachers stay in users (role ST / ME / TC); a student's class and school UDISE code stay in users.profile;
--   * a school is its 11-digit UDISE code (there is no schools table): school_kits and clubs refer to the code;
--   * a project can point at the same project in the website's RoboValley Projects catalogue (catalogue_post_id), so the catalogue's
--     texts are not copied here;
--   * work samples and documents a student already sent (cw_contributions and their attachments), sign-ins (login_events) and
--     notifications are read from the existing tables: no copy and no notifications table.
-- New tables (every catalogue-like row has is_demo, so sample rows for local and preview copies are told apart and removed exactly):
--   school_kits               a school's kit inventory, by UDISE code
--   projects, project_steps   projects for given classes, the kits they need, and their numbered steps
--   student_project_progress  one row per step a student has completed (progress %, status and dates are worked out from it)
--   student_mentors           the mentors (users with role ME) assigned to a student
--   clubs, club_members       clubs and teams, who is in them (joined/left: the history), the role and an achievement
--   club_activities           what a club did and when
--   competitions              name, dates, place, and when the results were published (results stay hidden until then)
--   competition_entries       a student's entry, team name, result and achievement
--   certificates              a student's certificates with the issued file; a sample (demo) certificate never has a file
--   portfolio_items           work samples and documents (a file in its original format, or a link)
-- Only additions: no existing table, column or rule is changed, so it can be applied before or after the code that reads it.
-- Safe to run more than once. NOT applied automatically. Review, take a fresh backup, then run it yourself, e.g.:
--   node --env-file=.env.local scripts/migrate.mjs --expect-db <database name> --only 034          (dry run)
--   node --env-file=.env.local scripts/migrate.mjs --expect-db <database name> --only 034 --apply
-- Undo: db/rollback/034_down.sql (refuses while any of these tables holds a real, non-sample row).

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
    RAISE EXCEPTION 'The users table is missing: apply the earlier migrations first. Nothing was changed.';
  END IF;
END $$;

-- A school's kits. The school is its UDISE code, the same code students, teachers and school administrators give in their profile.
CREATE TABLE IF NOT EXISTS school_kits (
  id           integer      GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
  school_udise char(11)     NOT NULL,
  kit_name     varchar(100) NOT NULL,
  quantity     integer      NOT NULL DEFAULT 1,
  is_demo      boolean      NOT NULL DEFAULT false,
  updated_at   timestamptz  NOT NULL DEFAULT now(),
  CONSTRAINT school_kits_ck CHECK (school_udise ~ '^[0-9]{11}$' AND char_length(btrim(kit_name)) BETWEEN 1 AND 100 AND quantity BETWEEN 0 AND 100000)
);
CREATE UNIQUE INDEX IF NOT EXISTS school_kits_school_kit_uq ON school_kits (school_udise, lower(btrim(kit_name)));

-- class_levels uses the exact "Class or course" answers of the student profile (src/lib/roles.ts), so a student's class matches.
CREATE TABLE IF NOT EXISTS projects (
  id                integer       GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
  title             varchar(150)  NOT NULL,
  summary           varchar(1000) NOT NULL DEFAULT '',
  class_levels      text[]        NOT NULL DEFAULT '{}',
  kits              text[]        NOT NULL DEFAULT '{}',
  catalogue_post_id integer,
  is_active         boolean       NOT NULL DEFAULT true,
  is_demo           boolean       NOT NULL DEFAULT false,
  created_at        timestamptz   NOT NULL DEFAULT now(),
  updated_at        timestamptz   NOT NULL DEFAULT now(),
  CONSTRAINT projects_ck CHECK (char_length(btrim(title)) BETWEEN 1 AND 150 AND (catalogue_post_id IS NULL OR catalogue_post_id > 0)
    AND cardinality(kits) <= 30
    AND class_levels <@ ARRAY['Class 6–8', 'Class 9–10', 'Class 11–12', 'ITI', 'Polytechnic', 'Degree / B.Tech', 'Other']::text[])
);

CREATE TABLE IF NOT EXISTS project_steps (
  id         integer       GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
  project_id integer       NOT NULL REFERENCES projects (id) ON DELETE CASCADE,
  position   smallint      NOT NULL,
  title      varchar(150)  NOT NULL,
  detail     varchar(1000) NOT NULL DEFAULT '',
  CONSTRAINT project_steps_ck CHECK (position BETWEEN 1 AND 100 AND char_length(btrim(title)) BETWEEN 1 AND 150),
  CONSTRAINT project_steps_position_uq UNIQUE (project_id, position)
);

CREATE TABLE IF NOT EXISTS student_project_progress (
  user_id      bigint      NOT NULL REFERENCES users (id) ON DELETE CASCADE,
  step_id      integer     NOT NULL REFERENCES project_steps (id) ON DELETE CASCADE,
  completed_at timestamptz NOT NULL DEFAULT now(),
  CONSTRAINT student_project_progress_pkey PRIMARY KEY (user_id, step_id)
);
CREATE INDEX IF NOT EXISTS student_project_progress_step_idx ON student_project_progress (step_id);

CREATE TABLE IF NOT EXISTS student_mentors (
  student_id  bigint       NOT NULL REFERENCES users (id) ON DELETE CASCADE,
  mentor_id   bigint       NOT NULL REFERENCES users (id) ON DELETE CASCADE,
  assigned_at timestamptz  NOT NULL DEFAULT now(),
  note        varchar(300) NOT NULL DEFAULT '',
  is_demo     boolean      NOT NULL DEFAULT false,
  CONSTRAINT student_mentors_pkey PRIMARY KEY (student_id, mentor_id),
  CONSTRAINT student_mentors_ck CHECK (student_id <> mentor_id)
);
CREATE INDEX IF NOT EXISTS student_mentors_mentor_idx ON student_mentors (mentor_id);

CREATE TABLE IF NOT EXISTS clubs (
  id           integer      GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
  name         varchar(120) NOT NULL,
  kind         varchar(10)  NOT NULL DEFAULT 'club',
  description  varchar(500) NOT NULL DEFAULT '',
  school_udise char(11),
  is_demo      boolean      NOT NULL DEFAULT false,
  created_at   timestamptz  NOT NULL DEFAULT now(),
  CONSTRAINT clubs_ck CHECK (kind IN ('club', 'team') AND char_length(btrim(name)) BETWEEN 1 AND 120
    AND (school_udise IS NULL OR school_udise ~ '^[0-9]{11}$'))
);

CREATE TABLE IF NOT EXISTS club_members (
  club_id     integer      NOT NULL REFERENCES clubs (id) ON DELETE CASCADE,
  user_id     bigint       NOT NULL REFERENCES users (id) ON DELETE CASCADE,
  role        varchar(10)  NOT NULL DEFAULT 'member',
  joined_on   date         NOT NULL DEFAULT current_date,
  left_on     date,
  achievement varchar(200) NOT NULL DEFAULT '',
  CONSTRAINT club_members_pkey PRIMARY KEY (club_id, user_id),
  CONSTRAINT club_members_ck CHECK (role IN ('member', 'captain') AND (left_on IS NULL OR left_on >= joined_on))
);
CREATE INDEX IF NOT EXISTS club_members_user_idx ON club_members (user_id);

CREATE TABLE IF NOT EXISTS club_activities (
  id         integer      GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
  club_id    integer      NOT NULL REFERENCES clubs (id) ON DELETE CASCADE,
  title      varchar(150) NOT NULL,
  held_on    date         NOT NULL,
  detail     varchar(500) NOT NULL DEFAULT '',
  created_at timestamptz  NOT NULL DEFAULT now(),
  CONSTRAINT club_activities_ck CHECK (char_length(btrim(title)) BETWEEN 1 AND 150)
);
CREATE INDEX IF NOT EXISTS club_activities_club_idx ON club_activities (club_id, held_on DESC);

-- Results stay hidden from students until results_published_at is set.
CREATE TABLE IF NOT EXISTS competitions (
  id                   integer      GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
  name                 varchar(150) NOT NULL,
  starts_on            date         NOT NULL,
  ends_on              date,
  location             varchar(150) NOT NULL DEFAULT '',
  results_published_at timestamptz,
  is_demo              boolean      NOT NULL DEFAULT false,
  created_at           timestamptz  NOT NULL DEFAULT now(),
  CONSTRAINT competitions_ck CHECK (char_length(btrim(name)) BETWEEN 1 AND 150 AND (ends_on IS NULL OR ends_on >= starts_on))
);

CREATE TABLE IF NOT EXISTS competition_entries (
  competition_id integer      NOT NULL REFERENCES competitions (id) ON DELETE CASCADE,
  user_id        bigint       NOT NULL REFERENCES users (id) ON DELETE CASCADE,
  team_name      varchar(120) NOT NULL DEFAULT '',
  registered_at  timestamptz  NOT NULL DEFAULT now(),
  result         varchar(20),
  achievement    varchar(200) NOT NULL DEFAULT '',
  CONSTRAINT competition_entries_pkey PRIMARY KEY (competition_id, user_id),
  CONSTRAINT competition_entries_ck CHECK (result IS NULL OR result IN ('winner', 'runner_up', 'finalist', 'merit', 'participated'))
);
CREATE INDEX IF NOT EXISTS competition_entries_user_idx ON competition_entries (user_id);

-- A real certificate is always the issued file. A sample (demo) certificate never carries a file: its download is a generated PDF
-- marked "SAMPLE – NOT A VALID CERTIFICATE".
CREATE TABLE IF NOT EXISTS certificates (
  id             integer      GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
  user_id        bigint       NOT NULL REFERENCES users (id) ON DELETE CASCADE,
  title          varchar(150) NOT NULL,
  issuer         varchar(150) NOT NULL DEFAULT 'RoboValley',
  issued_on      date         NOT NULL DEFAULT current_date,
  club_id        integer      REFERENCES clubs (id) ON DELETE SET NULL,
  competition_id integer      REFERENCES competitions (id) ON DELETE SET NULL,
  project_id     integer      REFERENCES projects (id) ON DELETE SET NULL,
  file_name      varchar(200),
  mime           varchar(40),
  byte_size      integer,
  file_sha256    char(64),
  data           bytea,
  is_demo        boolean      NOT NULL DEFAULT false,
  created_at     timestamptz  NOT NULL DEFAULT now(),
  CONSTRAINT certificates_ck CHECK (char_length(btrim(title)) BETWEEN 1 AND 150 AND char_length(btrim(issuer)) BETWEEN 1 AND 150),
  CONSTRAINT certificates_file_ck CHECK (
    (is_demo AND data IS NULL AND file_name IS NULL AND mime IS NULL AND byte_size IS NULL AND file_sha256 IS NULL)
    OR (NOT is_demo AND data IS NOT NULL AND char_length(btrim(file_name)) BETWEEN 1 AND 200
        AND mime IN ('application/pdf', 'image/png', 'image/jpeg')
        AND byte_size BETWEEN 1 AND 10485760 AND octet_length(data) = byte_size AND file_sha256 ~ '^[0-9a-f]{64}$'))
);
CREATE INDEX IF NOT EXISTS certificates_user_idx ON certificates (user_id, issued_on DESC);

-- A work sample or a document: a file kept in its original format, or a link. Sample (demo) items never carry a file.
CREATE TABLE IF NOT EXISTS portfolio_items (
  id          integer       GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
  user_id     bigint        NOT NULL REFERENCES users (id) ON DELETE CASCADE,
  kind        varchar(12)   NOT NULL,
  title       varchar(150)  NOT NULL,
  description varchar(1000) NOT NULL DEFAULT '',
  project_id  integer       REFERENCES projects (id) ON DELETE SET NULL,
  link_url    varchar(500),
  file_name   varchar(200),
  mime        varchar(80),
  byte_size   integer,
  file_sha256 char(64),
  data        bytea,
  is_demo     boolean       NOT NULL DEFAULT false,
  created_at  timestamptz   NOT NULL DEFAULT now(),
  CONSTRAINT portfolio_items_ck CHECK (kind IN ('work_sample', 'document') AND char_length(btrim(title)) BETWEEN 1 AND 150
    AND (link_url IS NULL OR link_url ~ '^https://[^[:space:]]+$')),
  CONSTRAINT portfolio_items_file_ck CHECK (
    (data IS NULL AND file_name IS NULL AND mime IS NULL AND byte_size IS NULL AND file_sha256 IS NULL AND (is_demo OR link_url IS NOT NULL))
    OR (NOT is_demo AND data IS NOT NULL AND char_length(btrim(file_name)) BETWEEN 1 AND 200
        AND mime IN ('application/pdf', 'image/png', 'image/jpeg',
                     'application/vnd.openxmlformats-officedocument.wordprocessingml.document',
                     'application/vnd.openxmlformats-officedocument.presentationml.presentation')
        AND byte_size BETWEEN 1 AND 10485760 AND octet_length(data) = byte_size AND file_sha256 ~ '^[0-9a-f]{64}$'))
);
CREATE INDEX IF NOT EXISTS portfolio_items_user_idx ON portfolio_items (user_id, created_at DESC);

COMMENT ON TABLE student_project_progress IS 'One row per project step a student completed. Written only by the student (Student Dashboard), for their own user id.';
COMMENT ON TABLE certificates IS 'A student''s certificates. Downloads go through an endpoint that checks the signed-in student owns the row; sample rows (is_demo) never have a file.';

COMMIT;
