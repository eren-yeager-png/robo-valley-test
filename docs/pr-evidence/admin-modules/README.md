# Every Admin module, Overview to Settings: before and after

Real browser screenshots from our own headless Edge, light theme, of the local app with made-up data only, signed in as the made-up
administrator.

How they were made (30-11-2026):

| Folder | Code |
|---|---|
| `before/` | main, commit `9889d70`, built in a throw-away worktree with `next build` |
| `after/` | this PR, commit `85c07eb`, built the same way |

Each pair was served with `next start` on the same throw-away database:
- **`db010`:** a fresh database with migrations 001 to 010 only, which has none of the contribution features' tables;
- **`db031`:** the same with 001 to 031 applied through the guarded runner and no contributions (the empty states);
- **`demo`:** 031 plus the demo data, made with each side's OWN demo scripts (main's for `before/`, this PR's for `after/`), so the
  pair shows what the scripts add.

A pair is the same screen, database and viewport (1440 px desktop, or 390 px phone at 844 px tall) in both folders, under the same
file name.

What the pairs show:
- **db010, every page.**
  - The banner "This database is behind the code: migrations 011 to 031 are not applied … Setup steps" becomes **"Some features aren't
    set up yet, contact your developer."**
  - Each page's own message drops the migration numbers and the pointer to Settings, for example "Reviewing is not set up yet.
    Contact your developer."
- **Community Ideas, db010.** "Community Ideas is not available right now. Please try again later." becomes the plain "Community
  Ideas is not set up yet. Contact your developer." with the clean empty state.
- **Community Ideas, db031.** A clean empty-state card, without the staff note.
- **Audit Log, db010.** Missing tables no longer look like "Nothing has been recorded yet."; the page says the audit log is not set up
  yet. Its notices, and the Overview's, are now drawn as notices.
- **Settings.** The migration table and the developer commands are gone; the plain banner shows instead. The commands are in
  `docs/migrations.md`.
- **Demo data.** Plugins shows two demo plugins instead of "No plugins installed."; Sector Forms shows a plugin's field; Users & Roles
  shows the demo moderator's sectors; the Audit Log shows the plugin events.

| Screen | Before | After | Viewport |
|---|---|---|---|
| Overview, db010 | `before/overview-db010-1440.png` | `after/overview-db010-1440.png` | 1440 px (desktop) |
| Overview, db010 | `before/overview-db010-390.png` | `after/overview-db010-390.png` | 390 px (mobile) |
| Publish Requests, db010 | `before/publish-requests-db010-1440.png` | `after/publish-requests-db010-1440.png` | 1440 px (desktop) |
| Publish Requests, db010 | `before/publish-requests-db010-390.png` | `after/publish-requests-db010-390.png` | 390 px (mobile) |
| Moderation, db010 | `before/moderation-db010-1440.png` | `after/moderation-db010-1440.png` | 1440 px (desktop) |
| Moderation, db010 | `before/moderation-db010-390.png` | `after/moderation-db010-390.png` | 390 px (mobile) |
| Sector Forms, db010 | `before/sector-forms-db010-1440.png` | `after/sector-forms-db010-1440.png` | 1440 px (desktop) |
| Sector Forms, db010 | `before/sector-forms-db010-390.png` | `after/sector-forms-db010-390.png` | 390 px (mobile) |
| Sectors, db010 | `before/sectors-db010-1440.png` | `after/sectors-db010-1440.png` | 1440 px (desktop) |
| Sectors, db010 | `before/sectors-db010-390.png` | `after/sectors-db010-390.png` | 390 px (mobile) |
| Plugins, db010 | `before/plugins-db010-1440.png` | `after/plugins-db010-1440.png` | 1440 px (desktop) |
| Plugins, db010 | `before/plugins-db010-390.png` | `after/plugins-db010-390.png` | 390 px (mobile) |
| Users & Roles, db010 | `before/users-db010-1440.png` | `after/users-db010-1440.png` | 1440 px (desktop) |
| Community Ideas, db010 | `before/community-ideas-db010-1440.png` | `after/community-ideas-db010-1440.png` | 1440 px (desktop) |
| Community Ideas, db010 | `before/community-ideas-db010-390.png` | `after/community-ideas-db010-390.png` | 390 px (mobile) |
| Audit Log, db010 | `before/audit-log-db010-1440.png` | `after/audit-log-db010-1440.png` | 1440 px (desktop) |
| Audit Log, db010 | `before/audit-log-db010-390.png` | `after/audit-log-db010-390.png` | 390 px (mobile) |
| Manage Categories, db010 | `before/categories-db010-1440.png` | `after/categories-db010-1440.png` | 1440 px (desktop) |
| Manage Datasets, db010 | `before/datasets-db010-1440.png` | `after/datasets-db010-1440.png` | 1440 px (desktop) |
| Upload Files, db010 | `before/upload-db010-1440.png` | `after/upload-db010-1440.png` | 1440 px (desktop) |
| Upload History, db010 | `before/upload-history-db010-1440.png` | `after/upload-history-db010-1440.png` | 1440 px (desktop) |
| Login Activity, db010 | `before/login-activity-db010-1440.png` | `after/login-activity-db010-1440.png` | 1440 px (desktop) |
| Reports & Analytics, db010 | `before/reports-db010-1440.png` | `after/reports-db010-1440.png` | 1440 px (desktop) |
| Settings, db010 | `before/settings-db010-1440.png` | `after/settings-db010-1440.png` | 1440 px (desktop) |
| Settings, db010 | `before/settings-db010-390.png` | `after/settings-db010-390.png` | 390 px (mobile) |
| Community Ideas, db031 (no ideas) | `before/community-ideas-db031-1440.png` | `after/community-ideas-db031-1440.png` | 1440 px (desktop) |
| Community Ideas, db031 (no ideas) | `before/community-ideas-db031-390.png` | `after/community-ideas-db031-390.png` | 390 px (mobile) |
| Settings, db031 | `before/settings-db031-1440.png` | `after/settings-db031-1440.png` | 1440 px (desktop) |
| Settings, db031 | `before/settings-db031-390.png` | `after/settings-db031-390.png` | 390 px (mobile) |
| Plugins, demo data | `before/plugins-demo-1440.png` | `after/plugins-demo-1440.png` | 1440 px (desktop) |
| Sector Forms, demo data | `before/sector-forms-demo-1440.png` | `after/sector-forms-demo-1440.png` | 1440 px (desktop) |
| Users & Roles, demo data | `before/users-demo-1440.png` | `after/users-demo-1440.png` | 1440 px (desktop) |
| Audit Log, demo data | `before/audit-log-demo-1440.png` | `after/audit-log-demo-1440.png` | 1440 px (desktop) |

Unpaired files: none (33 pairs; every file in `before/` has its partner in `after/`).
