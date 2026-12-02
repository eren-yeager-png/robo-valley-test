# Database migrations

For the developer. An administrator sees only one plain line in the admin portal while the database lacks a migration the code
needs: **"Some features aren't set up yet, contact your developer."** Everything below (which migrations, which database, the
commands) used to be on Admin > Settings and lives here now.

## 1. How the app knows what a database has

- The migrations are `db/migrations/001_*.sql` to `033_*.sql`, applied in number order by the guarded runner
  `scripts/migrate.mjs` (`npm run db:migrate`).
- **There is no tracking table.** Whether a migration is applied is read from the database's real schema (its tables, columns,
  indexes, constraints, functions and triggers) by `scripts/migration-status.mjs`. Nothing has to be written to know, and nothing can
  drift: a migration is "applied" exactly when its objects exist in the database the app talks to.
- The app reads exactly one setting for its database: `DATABASE_URL` (`src/lib/db.ts`). Nothing else picks a database.
- Nothing applies or undoes migrations automatically: the build is `next build`, `vercel.json` only schedules a clean-up cron, and
  there are no CI workflows. Migrations change a database only when a person runs the runner with `--apply`.

## 2. Which database is the app using? Read the server log

When a server instance starts, it writes one line that names its database and lists what is missing. Search the server logs
(Vercel > the project > Logs) for `schema check`:

```
schema check: DATABASE BEHIND THE CODE: database "neondb" on Neon endpoint ep-xxxx-xxxx-123456 (Vercel production, git branch main,
commit 1a2b3c4) lacks 2 migrations (migrations 032 and 033): 032 service categories, 033 plugins module removed. The features that
need them answer "not set up" until they are applied (docs/migrations.md).
```

or, when everything is applied:

```
schema check: every migration is applied on database "neondb" on Neon endpoint ep-xxxx-xxxx-123456 (Vercel production, ...).
```

- The **endpoint id** (`ep-...`) names the Neon branch: Neon Console > the project > Branches > open a branch > its compute shows
  the endpoint id. Every branch has its own.
- The line never contains a password or the database user.
- Each "not set up" answer also writes one line (`not set up: <feature>; this database lacks migrations ...`).
- Read-only check from your computer, against the database in `DATABASE_URL` of that PowerShell window:
  `npm run db:migrate -- --expect-db <database name> --status` (it prints the endpoint id too).

## 3. Why migrations can look like they "went missing"

A migration never disappears from a database by itself (see section 1). When the app says a migration is missing although it was
applied, it was applied to **a different database** from the one in the app's `DATABASE_URL`, or that database was replaced. The
ways this happens:

1. **Every Neon branch is a full, separate copy, and they all have the same database name.** A project's branches (the main branch,
   backup branches, a staging branch, preview branches) are all called `neondb` by default. `--expect-db neondb` therefore matches
   every one of them: it confirms the name, not the branch.
2. **The connection string is copied from the wrong branch.** Neon Console > Connect shows the connection string of the branch
   selected in that dialog (often the default branch, or the branch you just created, such as a fresh backup). Copying it from there
   and running the migrations applies them to that branch, while the app keeps reading another.
3. **Each Vercel environment has its own `DATABASE_URL`.** Production, Preview and Development can point at different branches or
   projects (the Neon integration can also create one branch per preview deployment). A migration applied through a Preview or
   staging setup is not in Production.
4. **A branch was taken back or swapped.** Neon "Reset from parent", restoring a branch from another branch or a point in time, or
   changing the app's `DATABASE_URL` to another branch all make the app see an older schema.

How to rule each one out: compare the **endpoint id** in the app's start-up line (section 2) with the endpoint id of the connection
string you are about to use, and always run the runner with `--expect-host <that endpoint id>`. The runner enforces it: `--apply`
on a database that is not on this computer is refused without `--expect-host`, because the database name alone (`neondb` on every
branch) cannot tell branches apart.

**Ask the live app before applying** (read only; nothing is written by the check itself):

```powershell
npm run db:live-check -- --app https://<the live app>
```

It sends three requests to the app's public categories address and looks for them in the database of that window's `DATABASE_URL`:
the app counts each request in the database it writes to (`api_rate_limits`). "CONFIRMED" means the live app writes to this
database, and it prints the endpoint id to pass to `--expect-host`; "NOT CONFIRMED" means the app uses another database: do not apply
there. It also compares the public category data with this database (a copy of the data would match that, but not the counts). Take the endpoint id from the app's
own log line or from Vercel's `DATABASE_URL` for Production, never from a connection string copied for the same run: a check against
a value from the same source as the connection string proves nothing.

## 4. Applying migrations (PowerShell)

These steps change a database. For a live database, get approval first. Rehearse on a copy first (section 6).

1. Check the target (`npm run db:live-check`, section 3) and that a fresh backup exists (section 5).
2. Point this window at the target and check, read-only:

   ```powershell
   $env:DATABASE_URL = "<connection string of the TARGET database>"   # this window only; never save it in a file in the repo
   $ep = "<endpoint id from the app's start-up line>"                   # e.g. ep-xxxx-xxxx-123456
   npm run db:migrate -- --expect-db neondb --expect-host $ep --status
   ```

3. Dry run, then apply, **one migration at a time, lowest number first** (the runner refuses to skip one unless `--allow-gaps`):

   ```powershell
   npm run db:migrate -- --expect-db neondb --expect-host $ep --only 011            # dry run: shows what would run, changes nothing
   npm run db:migrate -- --expect-db neondb --expect-host $ep --only 011 --apply    # apply it
   # ... the same for 012, 013, ... up to the last one --status listed as missing
   ```

4. Run `--status` again: every migration should say applied. Restart or redeploy is not needed; the admin banner disappears within a
   minute, and the next server start logs "every migration is applied".

The runner prints only the database name and the endpoint id, never the password. A migration that is already applied is skipped
(`--force` re-runs it on purpose).

## 5. Backup and rollback

- **Backup before applying:** Neon Console > Branches > the app's branch > Create branch (a copy of the current data, e.g.
  `backup-before-032-033-<date>`). Write down its name and creation time; it is the rollback point.
- **Rollback, whole database (fastest, all changes since the backup are lost):** Neon > the app's branch > Restore > from the backup
  branch. The endpoint id stays the same, so the app needs no change.
- **Rollback, migration by migration:** run the `db/rollback/NNN_down.sql` files in **reverse** order with
  `--file db/rollback/NNN_down.sql --apply`. Data that only the newer features stored is removed with them, and some down files
  refuse while such data exists (e.g. `029_down.sql` while demo ideas exist).
- Nothing in the app has to be rolled back with the database: pages that need a missing migration answer "not set up".

## 6. Order, idempotency and rehearsal

- **Order:** every migration lists what it needs (`requires` in `scripts/migration-status.mjs`), and each file checks it inside the
  database (for example 029 stops with "apply migration 027 first"). Apply them in number order.
- **Idempotent:** every file can run again safely (`CREATE ... IF NOT EXISTS`, guarded `DO` blocks); a second run changes nothing.
- **Rehearsed locally** on a throw-away copy at 010 with the repo's tools: every migration 011 to 033 in order, each dry run and
  applied, then the whole set again (all skipped), forced re-runs (no change), all rollbacks in reverse and the set again
  (`tools/contribution-e2e/migrations-twice.mjs` checks every migration twice on a fresh database).
- **Rehearse on a copy of the live data first:** Neon > the app's branch > Create branch (a copy), take that copy's connection string
  and endpoint id, run sections 4.2 to 4.4 against it, and check the app against it (for example `next start` on your computer with
  that `DATABASE_URL`). Then delete the copy and repeat on the real branch.

## 7. Demo data (never on the live site)

`npm run seed:contribution-demo` and `npm run seed:sample` fill a **local or preview** copy so no admin page is empty;
`npm run demo:remove` takes out exactly what they added (`cw_contributions.is_demo` ideas, reserved id ranges,
`@demo.robovalley.test` / `@sample.robovalley.test` accounts, and `rv-demo-` plugins an earlier demo seed added while the plugin
tables still exist). All three refuse unless `DEMO_MODE=1` is set,
`NODE_ENV`/`VERCEL_ENV` is not `production`, `--expect-db` matches, and the database is on your computer or is the exact
`--preview-host`. On the live site the public Community Ideas list also hides demo ideas.

## 8. Migrations 032 and 033: apply them right after the code that needs them is live

Both are written for the code of the same release. The code works with and without them (a missing table answers "not set up" or
falls back), but the code **before** that release does not know them, so apply them after the deploy, in this order:

1. Deploy the release (merge; Vercel builds `main`).
2. Take a fresh backup (section 5). For 033 also export the two tables it drops, to a file kept **outside** the repository:

   ```powershell
   docker run --rm -e DATABASE_URL postgres:16-alpine sh -c 'pg_dump --data-only -t plugins -t plugin_fields "$DATABASE_URL"' > plugins-backup.sql
   ```

3. `--status`, then dry run and apply **032**, then **033**, one at a time (section 4), then `--status` again.

What they do:

- **032 service categories.** The Find a Service categories move from a fixed list (in the code and in the CHECK constraint of 007)
  into the table `service_categories`, so an administrator can add one ("+ Add Category" on Upload Files). The six existing
  categories are inserted with their slugs, names and search words; every dataset gets `category_id` (kept equal to its slug by a
  trigger, both ways); "one live dataset per category" is unchanged. On the code before this release it would show the admin banner
  (that code reads 007's fixed list as part of 007). Undo: `db/rollback/032_down.sql` (refuses while a category an administrator
  added still exists or has datasets).
- **033 plugins module removed.** Fields a WordPress plugin added become normal fields (source `admin`; name, description, icon,
  status, contributions and Contribute buttons unchanged; one Audit Log line per field records which plugin added it). Then the
  plugin registry is dropped: the tables `plugins` and `plugin_fields`, `sector_robot_types.plugin_key` (with its foreign key and
  index) and the rule that a plugin's field could never be deleted. **Never before the deploy:** the code before this release reads
  `plugin_key`, so its Sector Forms and Moderation would lose field status, description and icon, and its admin pages would show the
  banner. Undo: `db/rollback/033_down.sql` brings back the empty structure; reload the rows from the export, then set
  `source = 'plugin'` and `plugin_key` again on the fields the Audit Log lines name.

After 033: remove `RV_PLUGIN_SYNC_SECRET` from the app's environment (Vercel), and `RV_CONTRIBUTION_SYNC_SECRET` /
`RV_CONTRIBUTION_SYNC_URL` from `wp-config.php` if they are set. Nothing reads them any more.

## 9. Migration 034: the Student Dashboard (apply it before or after the deploy)

034 only **adds** tables, so the code before and after the release both work with it: apply it first (then the admin banner never
shows) or right after the deploy. Take a fresh backup (section 5), `--status`, dry run, apply **034** (section 4), `--status` again.

What it adds, for the Student Dashboard's pages (Projects, Mentors, Clubs & teams, Competitions, Portfolio & certificates; Home and
Notifications summarise them):

- `school_kits` (a school's kits, by its 11-digit UDISE code), `projects` (title, summary, the classes it suits, the kits it needs,
  optionally the same project's id in the website's RoboValley Projects catalogue), `project_steps`, and
  `student_project_progress` (one row per step a student ticked; the only table a student writes, through
  `POST /api/student/progress`);
- `student_mentors` (mentors are users with role ME), `clubs`, `club_members` (joined/left = the history, role, achievement),
  `club_activities`, `competitions` (results stay hidden until `results_published_at` is set) and `competition_entries`;
- `certificates` and `portfolio_items`: files kept in their original format and downloaded only through
  `/api/student/certificates/<id>`, `/api/student/portfolio/<id>` and `/api/student/attachments/<id>`, which check that the signed-in
  student owns the row (anything else is a plain 404).

It reuses what exists instead of copying it: students, mentors and their profiles (`users`), sign-ins (`login_events`, for "days
active"), and the student's own published ideas and their attachments (`cw_contributions`, `cw_contribution_attachments`, read only).
Notifications are worked out from these records; there is no notifications table.

Until 034 is applied, the student pages show their friendly empty states and the server log says once per area
`student dashboard: the <area> records are not set up in this database yet (migration 034, ...)`; the start-up log line lists 034 as
missing like any other migration.

Every catalogue-like row has `is_demo`. `npm run seed:student-demo` (sample accounts at `@demo.robovalley.test`, projects, kits,
clubs, competitions, sample certificates without files) and `npm run demo:student:remove` follow the rules of section 7, and sample
rows never show while `VERCEL_ENV` is `production` unless `DEMO_MODE=1`. Undo: `db/rollback/034_down.sql` (refuses while any of the
tables holds a real, non-sample row).

## 10. Migration 036: the website's other sectors in the Contribute form (apply it right after the deploy)

036 adds **data only**: three rows of `sectors`, each inserted only when its slug is missing (`healthcare`, `automotive-mobility`,
`manufacturing-industrial`, open, not sample rows). Nothing else is changed, and an existing row is never touched (a sector an
administrator switched off stays off). Running it twice changes nothing. 035 is reserved for the role portals work; 036 neither
needs it nor touches what it adds, so either can be applied first.

Why: every sector page's "Contribute to this sector" sends the page's own slug, and the Contribute form lists only the open sectors
of this table. Before 036 only Agriculture & Dairy (016) was there, so the other sector pages' buttons said "The sector in the link
you followed is not open for contributions right now".

Take a fresh backup (section 5), `--status`, dry run, apply **036** (section 4), `--status` again. Because 036 adds rows, not
objects, `scripts/migration-status.mjs` counts it as applied when the three sectors exist (its `sector` checks). Until it is
applied, the start-up log line lists 036 as missing like any other migration, and those three pages' buttons keep the message
above. No robot types and no sector questions are added: the form does not need them, and administrators add them in Sector forms.

Undo: `db/rollback/036_down.sql`. It refuses (and changes nothing) while any of the three sectors is used anywhere, and it keeps a
row an administrator has changed since.

## 11. Migration 035: role verification (apply it before the deploy)

036 may already be applied (section 10): that is fine. The runner refuses a migration only when an EARLIER-numbered one is
missing, so 035 runs after 036 like any other.

035 only **adds** two columns to `users`, and the code before this release never reads them, so apply it first. Take a fresh backup
(section 5), `--status`, dry run, apply **035** (section 4), `--status` again. Then deploy.

- `users.role_verified_at`: when an administrator approved the person's role;
- `users.role_verified_by`: who approved it (a foreign key to `users`, `ON DELETE SET NULL`).

Only Admin → Role verification writes them (Approve), and each approval is in the Audit Log ("Roles and sectors"). The roles that need
the check are Teacher, School administrator, Management official, Mentor, Trainer, CSR sponsor and College / industry partner. Until
an administrator approves them they see "Your account is being checked" and only the shared items. That includes accounts that existed
before 035: approve them in Admin → Role verification.

The release fails closed without 035: those roles see "Your account is being checked", Role verification says "Not set up yet" (its
Approve answers 503), and the start-up log line lists 035 as missing like any other migration.

`npm run seed:portals-demo` (sample accounts for every role at `@demo.robovalley.test`) and `npm run demo:portals:remove` follow the rules
of section 7. Undo: `db/rollback/035_down.sql` drops both columns. It refuses while any approval would be lost, unless the session sets
`rv.allow_role_data_loss = 'yes'`.
