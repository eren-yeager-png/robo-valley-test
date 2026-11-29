# The five Admin pages when the database lacks migrations: before and after

Screenshots of the local app (`tools/contribution-e2e`, made-up data only), signed in as the made-up administrator unless the name
says `moderator`, light theme. Pages: Publish Requests (`/admin/approvals`), Moderation, Sector Forms, Sectors, Plugins, and Settings.

| State | What it shows | Files |
|---|---|---|
| `before` | The code on main, on a database with migrations 001-010 only: the five errors as they appear today | `<page>-{1440,1024,390}-before.png`, `settings-1440-before.png` (10 Applied, 21 Missing) |
| `after-db-behind` | This PR, the same kind of database (001-010): every admin page carries one notice at the top ("This database is behind the code: migrations 011 to 031 are not applied", link to the setup steps), and each page's message names the missing migrations | `<page>-{1440,390}-after-db-behind.png`, `settings-1440-after-db-behind.png` |
| `after-migrated` | This PR, after migrations 011 to 031 were applied with the guarded runner (dry run, then `--apply`, in order) and the end-to-end flows created real records: all five pages work, no notice | `<page>-{1440,1024,390}-after-migrated.png`, `settings-1440-after-migrated.png` (31 Applied), `moderation-moderator-1440-after-migrated.png` |

`<page>` is `publish-requests`, `moderation`, `sector-forms`, `sectors` or `plugins`. No page scrolls sideways at any width; the
sidebar, navigation and buttons are unchanged.
