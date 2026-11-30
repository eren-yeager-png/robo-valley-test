# The five Admin pages when the database lacks migrations: before and after

Real browser screenshots: our own headless Edge, light theme. They show the local app with made-up data only, signed in as the
made-up administrator, or the made-up moderator where the name says `moderator`.

How they were made (29-11-2026):

| Folder | Code |
|---|---|
| `before/` | main, commit `7e23506`, checked out in a throw-away worktree and built there with `next build` |
| `after/` | this PR, commit `f04b287` (the code is `6e63d30`; later commits change only this folder), built the same way in the same throw-away worktree |

Both builds were served with `next start` on the same two throw-away databases, one after the other:
- **database behind**: a fresh database with migrations 001 to 010 only, the state that gives the five errors;
- **migrated**: a database with 001 to 031 applied through the guarded runner, holding records from the end-to-end flows.

A pair is the same screen, database and viewport (1440, 1024 or 390 px wide; 390 is a phone, 844 px tall) in both folders, under the
same file name.

What the pairs show:
- **Database behind.** Before: each page shows a vague error, for example "The contribution workflow is not set up yet." After:
  - every admin page carries one notice at the top ("This database is behind the code: migrations 011 to 031 are not applied") with
    a link to the setup steps;
  - each page's own message names the missing migrations and says that nothing was changed;
  - Settings lists 10 Applied and 21 Missing, as before.
- **Migrated.** Before and after show the same working pages, with no notice. This PR changes only what a page says when a
  migration is missing.

No page scrolls sideways at any width. The sidebar, navigation and buttons are unchanged.

| Screen | Before | After | Viewport |
|---|---|---|---|
| Moderation as the moderator, migrated | `before/moderation-moderator-1440-migrated.png` | `after/moderation-moderator-1440-migrated.png` | 1440 px (desktop) |
| Moderation as the moderator, migrated | `before/moderation-moderator-1024-migrated.png` | `after/moderation-moderator-1024-migrated.png` | 1024 px (tablet / small desktop) |
| Moderation as the moderator, migrated | `before/moderation-moderator-390-migrated.png` | `after/moderation-moderator-390-migrated.png` | 390 px (mobile) |
| Moderation, database behind | `before/moderation-1440-db-behind.png` | `after/moderation-1440-db-behind.png` | 1440 px (desktop) |
| Moderation, database behind | `before/moderation-1024-db-behind.png` | `after/moderation-1024-db-behind.png` | 1024 px (tablet / small desktop) |
| Moderation, database behind | `before/moderation-390-db-behind.png` | `after/moderation-390-db-behind.png` | 390 px (mobile) |
| Moderation, migrated | `before/moderation-1440-migrated.png` | `after/moderation-1440-migrated.png` | 1440 px (desktop) |
| Moderation, migrated | `before/moderation-1024-migrated.png` | `after/moderation-1024-migrated.png` | 1024 px (tablet / small desktop) |
| Moderation, migrated | `before/moderation-390-migrated.png` | `after/moderation-390-migrated.png` | 390 px (mobile) |
| Plugins, database behind | `before/plugins-1440-db-behind.png` | `after/plugins-1440-db-behind.png` | 1440 px (desktop) |
| Plugins, database behind | `before/plugins-1024-db-behind.png` | `after/plugins-1024-db-behind.png` | 1024 px (tablet / small desktop) |
| Plugins, database behind | `before/plugins-390-db-behind.png` | `after/plugins-390-db-behind.png` | 390 px (mobile) |
| Plugins, migrated | `before/plugins-1440-migrated.png` | `after/plugins-1440-migrated.png` | 1440 px (desktop) |
| Plugins, migrated | `before/plugins-1024-migrated.png` | `after/plugins-1024-migrated.png` | 1024 px (tablet / small desktop) |
| Plugins, migrated | `before/plugins-390-migrated.png` | `after/plugins-390-migrated.png` | 390 px (mobile) |
| Publish Requests, database behind (001-010) | `before/publish-requests-1440-db-behind.png` | `after/publish-requests-1440-db-behind.png` | 1440 px (desktop) |
| Publish Requests, database behind (001-010) | `before/publish-requests-1024-db-behind.png` | `after/publish-requests-1024-db-behind.png` | 1024 px (tablet / small desktop) |
| Publish Requests, database behind (001-010) | `before/publish-requests-390-db-behind.png` | `after/publish-requests-390-db-behind.png` | 390 px (mobile) |
| Publish Requests, migrated (001-031) | `before/publish-requests-1440-migrated.png` | `after/publish-requests-1440-migrated.png` | 1440 px (desktop) |
| Publish Requests, migrated (001-031) | `before/publish-requests-1024-migrated.png` | `after/publish-requests-1024-migrated.png` | 1024 px (tablet / small desktop) |
| Publish Requests, migrated (001-031) | `before/publish-requests-390-migrated.png` | `after/publish-requests-390-migrated.png` | 390 px (mobile) |
| Sector Forms, database behind | `before/sector-forms-1440-db-behind.png` | `after/sector-forms-1440-db-behind.png` | 1440 px (desktop) |
| Sector Forms, database behind | `before/sector-forms-1024-db-behind.png` | `after/sector-forms-1024-db-behind.png` | 1024 px (tablet / small desktop) |
| Sector Forms, database behind | `before/sector-forms-390-db-behind.png` | `after/sector-forms-390-db-behind.png` | 390 px (mobile) |
| Sector Forms, migrated | `before/sector-forms-1440-migrated.png` | `after/sector-forms-1440-migrated.png` | 1440 px (desktop) |
| Sector Forms, migrated | `before/sector-forms-1024-migrated.png` | `after/sector-forms-1024-migrated.png` | 1024 px (tablet / small desktop) |
| Sector Forms, migrated | `before/sector-forms-390-migrated.png` | `after/sector-forms-390-migrated.png` | 390 px (mobile) |
| Sectors, database behind | `before/sectors-1440-db-behind.png` | `after/sectors-1440-db-behind.png` | 1440 px (desktop) |
| Sectors, database behind | `before/sectors-1024-db-behind.png` | `after/sectors-1024-db-behind.png` | 1024 px (tablet / small desktop) |
| Sectors, database behind | `before/sectors-390-db-behind.png` | `after/sectors-390-db-behind.png` | 390 px (mobile) |
| Sectors, migrated | `before/sectors-1440-migrated.png` | `after/sectors-1440-migrated.png` | 1440 px (desktop) |
| Sectors, migrated | `before/sectors-1024-migrated.png` | `after/sectors-1024-migrated.png` | 1024 px (tablet / small desktop) |
| Sectors, migrated | `before/sectors-390-migrated.png` | `after/sectors-390-migrated.png` | 390 px (mobile) |
| Settings > Database setup, database behind | `before/settings-1440-db-behind.png` | `after/settings-1440-db-behind.png` | 1440 px (desktop) |
| Settings > Database setup, database behind | `before/settings-1024-db-behind.png` | `after/settings-1024-db-behind.png` | 1024 px (tablet / small desktop) |
| Settings > Database setup, database behind | `before/settings-390-db-behind.png` | `after/settings-390-db-behind.png` | 390 px (mobile) |
| Settings > Database setup, migrated | `before/settings-1440-migrated.png` | `after/settings-1440-migrated.png` | 1440 px (desktop) |
| Settings > Database setup, migrated | `before/settings-1024-migrated.png` | `after/settings-1024-migrated.png` | 1024 px (tablet / small desktop) |
| Settings > Database setup, migrated | `before/settings-390-migrated.png` | `after/settings-390-migrated.png` | 390 px (mobile) |


Unpaired files: none (39 pairs; every file in `before/` has its partner in `after/`).
