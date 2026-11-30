# "Contribute to This Sector" and the ONE plugin: before and after

Real browser screenshots: our own headless Edge, light theme. They show the local throw-away WordPress and app with made-up data.

How they were made (29-11-2026):

| Folder | Website | App |
|---|---|---|
| `before/` | main `7e23506`: robovalley-contribution 1.6.0 and the separate rv-contribution-v2 0.1.14, taken from git, as a live site has them | main `7e23506`, built with `next build` in a throw-away worktree |
| `after/` | this PR: robovalley-contribution 1.7.0 alone, with the Contribute form built in. These are the files of the ZIP `robovalley-contribution-1.7.0-plugin_5-03PM_29-11-2026.zip`, which equal commit `d0ff8b8` | this PR, commit `8dd3dcc`, built the same way (its app code is main's) |

Each run used its own copy of the same end-to-end database; both copies were made from one original at the same moment. Both runs
took the same scripted steps:
- a visitor on every website sector page;
- a student on the app's sector page and on both forms;
- a new sector with a long name, added through Admin > Sectors and as a WordPress page under Robots by Sector, then archived.

A pair is the same screen and viewport (1440, 1024 or 390 px wide; 390 is a phone, 844 px tall) in both folders, under the same file
name.

What the pairs show:
- **Sector pages**: "+ Contribute to this sector" is the same before and after. It has existed since robovalley-contribution 1.5.0
  and is right of the heading on its row, or full width below it on a phone. On a page whose title is switched off, it sits at the
  top right of the content. The scripted check also found exactly one button on every sector page in every role (visitor, student,
  member, parent, moderator, administrator, WordPress administrator); those views are not pictured.
- **The Contribute form opened with `?sector=` of a sector that is not open** (unknown, or archived in Admin > Sectors). Before: the
  normal list with nothing chosen and no word why. After: a note says that the sector in the link is not open for contributions right
  now, so none is chosen.
- **Share Your Idea opened the same way.** Before: a silent "Not sure". After: a note under the Sector question.

No page scrolls sideways at any width. The app's sector pages for the other three sectors were checked as well (one button, the
right link, at 1440 and 390) but are not pictured: the app's code is the same in both folders.

| Screen | Before | After | Viewport |
|---|---|---|---|
| Sector page in the app (Member portal): Agriculture & Dairy | `before/app-sector-page-agriculture-dairy-1440.png` | `after/app-sector-page-agriculture-dairy-1440.png` | 1440 px (desktop) |
| Sector page in the app (Member portal): Agriculture & Dairy | `before/app-sector-page-agriculture-dairy-390.png` | `after/app-sector-page-agriculture-dairy-390.png` | 390 px (mobile) |
| Contribute form, link with an archived sector | `before/current-form-archived-sector-1440.png` | `after/current-form-archived-sector-1440.png` | 1440 px (desktop) |
| Contribute form, link with a sector that does not exist | `before/current-form-unknown-sector-1440.png` | `after/current-form-unknown-sector-1440.png` | 1440 px (desktop) |
| Contribute form, link with a sector that does not exist | `before/current-form-unknown-sector-1024.png` | `after/current-form-unknown-sector-1024.png` | 1024 px (tablet / small desktop) |
| Contribute form, link with a sector that does not exist | `before/current-form-unknown-sector-390.png` | `after/current-form-unknown-sector-390.png` | 390 px (mobile) |
| Sector page (website): Agriculture & Dairy | `before/sector-page-agriculture-dairy-1440.png` | `after/sector-page-agriculture-dairy-1440.png` | 1440 px (desktop) |
| Sector page (website): Agriculture & Dairy | `before/sector-page-agriculture-dairy-1024.png` | `after/sector-page-agriculture-dairy-1024.png` | 1024 px (tablet / small desktop) |
| Sector page (website): Agriculture & Dairy | `before/sector-page-agriculture-dairy-390.png` | `after/sector-page-agriculture-dairy-390.png` | 390 px (mobile) |
| Sector page (website): Education | `before/sector-page-education-1440.png` | `after/sector-page-education-1440.png` | 1440 px (desktop) |
| Sector page (website): Education | `before/sector-page-education-1024.png` | `after/sector-page-education-1024.png` | 1024 px (tablet / small desktop) |
| Sector page (website): Education | `before/sector-page-education-390.png` | `after/sector-page-education-390.png` | 390 px (mobile) |
| Sector page (website) of a sector added during the check, long name | `before/sector-page-new-sector-long-name-1440.png` | `after/sector-page-new-sector-long-name-1440.png` | 1440 px (desktop) |
| Sector page (website) of a sector added during the check, long name | `before/sector-page-new-sector-long-name-1024.png` | `after/sector-page-new-sector-long-name-1024.png` | 1024 px (tablet / small desktop) |
| Sector page (website) of a sector added during the check, long name | `before/sector-page-new-sector-long-name-390.png` | `after/sector-page-new-sector-long-name-390.png` | 390 px (mobile) |
| Sector page (website) whose title is switched off: Healthcare | `before/sector-page-title-switched-off-1440.png` | `after/sector-page-title-switched-off-1440.png` | 1440 px (desktop) |
| Sector page (website) whose title is switched off: Healthcare | `before/sector-page-title-switched-off-1024.png` | `after/sector-page-title-switched-off-1024.png` | 1024 px (tablet / small desktop) |
| Sector page (website) whose title is switched off: Healthcare | `before/sector-page-title-switched-off-390.png` | `after/sector-page-title-switched-off-390.png` | 390 px (mobile) |
| Share Your Idea, link with a sector that does not exist | `before/share-your-idea-unknown-sector-1440.png` | `after/share-your-idea-unknown-sector-1440.png` | 1440 px (desktop) |
| Share Your Idea, link with a sector that does not exist | `before/share-your-idea-unknown-sector-1024.png` | `after/share-your-idea-unknown-sector-1024.png` | 1024 px (tablet / small desktop) |
| Share Your Idea, link with a sector that does not exist | `before/share-your-idea-unknown-sector-390.png` | `after/share-your-idea-unknown-sector-390.png` | 390 px (mobile) |


Unpaired files: none (21 pairs; every file in `before/` has its partner in `after/`).
