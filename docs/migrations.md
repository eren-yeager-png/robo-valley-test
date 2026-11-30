# Database migrations

For the developer. An administrator sees only one plain line in the admin portal while the database lacks a migration the code
needs: **"Some features aren't set up yet, contact your developer."** Everything below (which migrations, which database, the
commands) used to be on Admin > Settings and lives here now.

## 1. How the app knows what a database has

- The migrations are `db/migrations/001_*.sql` to `031_*.sql`, applied in number order by the guarded runner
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
commit 1a2b3c4) lacks 21 migrations (migrations 011 to 031): 011 api rate limits, 012 contributions, ... The features that need them
answer "not set up" until they are applied (docs/migrations.md).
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
string you are about to use, and always run the runner with `--expect-host <that endpoint id>`. Take the endpoint id from the app's
own log line or from Vercel's `DATABASE_URL` for Production, never from a connection string copied for the same run: a check against
a value from the same source as the connection string proves nothing.

## 4. Applying migrations (PowerShell)

These steps change a database. For a live database, get approval first. Rehearse on a copy first (section 6).

1. Check the target and that a fresh backup exists (section 5).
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
  `backup-before-011-031-<date>`). Write down its name and creation time; it is the rollback point.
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
- **Rehearsed locally** on a throw-away copy at 010 with the repo's tools: every migration 011 to 031 in order, each dry run and
  applied, then the whole set again (all skipped), forced re-runs (no change), all rollbacks in reverse and the set again
  (`tools/contribution-e2e/migrations-twice.mjs` checks every migration twice on a fresh database).
- **Rehearse on a copy of the live data first:** Neon > the app's branch > Create branch (a copy), take that copy's connection string
  and endpoint id, run sections 4.2 to 4.4 against it, and check the app against it (for example `next start` on your computer with
  that `DATABASE_URL`). Then delete the copy and repeat on the real branch.

## 7. Demo data (never on the live site)

`npm run seed:contribution-demo` and `npm run seed:sample` fill a **local or preview** copy so no admin page is empty;
`npm run demo:remove` takes out exactly what they added (`cw_contributions.is_demo` ideas, reserved id ranges,
`@demo.robovalley.test` / `@sample.robovalley.test` accounts, `rv-demo-` plugins). All three refuse unless `DEMO_MODE=1` is set,
`NODE_ENV`/`VERCEL_ENV` is not `production`, `--expect-db` matches, and the database is on your computer or is the exact
`--preview-host`. On the live site the public Community Ideas list also hides demo ideas.
