# Contribute routing, sector headings, Plugins module, "+ Add Category": before and after

Real browser screenshots from our own headless Edge (live sites blocked), light theme, of the local throw-away stack with made-up data
only: the app on 127.0.0.1, its own Postgres, and a throw-away WordPress (Astra) with the real RV Sector Bar 2.0.0 in every page's
header. Signed in as the made-up administrator where an admin page is shown.

How they were made (30-11-2026):

| Folder | Code |
|---|---|
| `before/` | main, commit `1642f20`, built in a throw-away worktree with `next build`, WordPress plugin 1.8.0 (main's) |
| `after/` | this PR, built the same way, WordPress plugin 1.9.0 |

Both sides use the same database. `before/` ran on it at migration 031 (with three test fields that a plugin had added); `after/` ran
after 032 and 033 were applied to it through the guarded runner (the same fields, converted). The same WordPress pages were used on
both sides. Same file name = same screen and viewport (1440 px desktop, 390 px phone).

| What | Files | Before | After |
|---|---|---|---|
| An administrator clicks "+ Contribute to this sector" | `1-admin-sector-page-1440.png`, `1-admin-click-landed-1440.png`, `1-admin-click.gif` | lands on Admin > Sector Forms | lands on **Admin > Moderation**, that sector (`after/1-admin-click-every-frame.png`: every distinct frame) |
| An administrator opens the member form's page directly | `2-admin-direct-form-url-1440.png`, `1-admin-direct.gif` | the member panel "Contribute to RoboValley" with "Reviewers do not send contributions" (the screen in the report) | sent on to **Moderation**. `after/2-admin-direct-every-frame.png` shows every distinct frame, recorded every 120 ms: the site's header and footer with an empty content area while the form checks who is signed in, then Moderation. No heading, frame, breadcrumb or message of the form is ever painted |
| Robots by Sector, the list of sectors | `3-robots-list-1440.png`, `3-robots-list-390.png` | no buttons | every sector heading (by its name, by its link, marked, a long name) has its button on the right, vertically centred, with the grey description under the heading. "Why robots?" (no sector) has none. On the phone the button is below at full width |
| Robots by Sector, a sector page | `3-robots-sector-1440.png`, `3-robots-sector-390.png` | the button in a sticky top-right rail | the same heading row on the page title; every field keeps its button |
| RoboValley Directory, the list of sectors | `3-directory-list-1440.png`, `3-directory-list-390.png` | no buttons | every sector heading has its button (with `source=directory`) |
| RoboValley Directory, a sector page | `3-directory-sector-1440.png`, `3-directory-sector-390.png` | no buttons at all | the heading row and a button on every field, all with `source=directory` and the app's sector of the same name |
| The admin sidebar | `4-admin-sidebar-1440.png` | has "Plugins" | no "Plugins" (`/admin/plugins` answers 308 to the Overview) |
| A field a plugin added (Sector Forms, Education, "Kit finder") | `5-former-plugin-field-1440.png` | badge "Added by plugin"; delete blocked ("managed by a plugin") | a normal field: badge "Admin", still Active, same description, Contribute, Edit, Rename, Archive and Delete as any field |
| Upload Files | `6-upload-files-1440.png` | no way to add a category | **+ Add Category** right of the dropdown; the dropdown A–Z |
| "+ Add Category" (after only) | `6-upload-add-category-modal-1440.png`, `-empty-`, `-duplicate-`, `6-upload-category-added-1440.png` | | the modal; an empty name and a duplicate ("atl labs") refused inline; after adding, the toast "Category 'Robotics Training Partners' added", the new category in the dropdown in its A–Z place and selected |
| Settings | `7-settings-1440.png`, `after/7-settings-before-032-033-are-applied-1440.png` | no banner (main knows migrations up to 031) | no banner once 032 and 033 are applied; before they are, the plain banner "Some features aren't set up yet, contact your developer." (the second file). The server log meanwhile names them: `schema check: DATABASE BEHIND THE CODE: … lacks 2 migrations (migrations 032 and 033): 032 service categories, 033 plugins module removed.` |
