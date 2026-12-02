# Evidence: long text stays inside its box

Taken on the local throw-away stack only (`tools/contribution-e2e`: the app on 127.0.0.1 with its own Postgres container, and the
local WordPress; live sites blocked in the test browser). The data has long texts in it (`tools/contribution-e2e/lib/long-text.mjs`):
- a 95-letter word;
- a 137-character file name;
- a 182-character link;
- a 90-character email address;
- a long name made of ordinary words.

The forms have them typed in.

| Folder | App | Plugin on the local WordPress |
|---|---|---|
| `before/` | main `1dcfb93` | robovalley-contribution 1.10.1 (main) |
| `after/` | this PR | robovalley-contribution 1.10.2 (this PR) |

`node tools/contribution-e2e/text-wrap.mjs --label before|after` measured 53 pages and states (every role, the Student
Dashboard, the admin, the website's Contribute form, a sector page, a directory sector page and Community Ideas) at 360, 768 and
1280 px. On each page it checks four things:
- whether the page scrolls sideways;
- whether any text or field leaves any box around it, unless that box scrolls sideways on purpose (a wide table in its card);
- whether a word shorter than 20 letters is broken inside;
- whether wrapped text covers a button, an image, an icon or a field.

| Run | Page views | With a problem |
|---|---|---|
| main `1dcfb93` | 159 | **19** (8 pages or states) |
| this PR | 159 | **0** |

The images are the 5 worst cases on main (all at 360 px) and the 2 worst at 1280 px, cropped at the problem, with the same crop on this PR. They are followed by Users & Roles
at 1366 px with the role portals PR's (#101) Verification column, taken on a local trial merge of #101 and this PR (never pushed).
The before shows "Make moderator", "View as" and the dates on two lines; the after shows one line each with no sideways scroll.

| File | What |
|---|---|
| `worst1-wp-contribute-form-360.png` | The website's Contribute form at 360 px: a photo's long file name (710 px out of its row before) |
| `worst2-student-dashboard-clubs-360.png` | Student Dashboard, Clubs at 360 px: an activity's long name and link (501 px out of the card before) |
| `worst3-student-dashboard-projects-360.png` | Student Dashboard, Projects at 360 px: a project's long title and kit (484 px out before) |
| `worst4-student-dashboard-portfolio-360.png` | Student Dashboard, Portfolio at 360 px: a certificate's issuer and a document's title (484 px out before) |
| `worst5-student-dashboard-competitions-360.png` | Student Dashboard, Competitions at 360 px: a place, a team and a certificate (484 px out before) |
| `desk1-student-dashboard-clubs-1280.png` | Desktop: Student Dashboard, Clubs at 1280 px: an activity's long link (366 px out of the card before) |
| `desk2-student-dashboard-projects-1280.png` | Desktop: Student Dashboard, Projects at 1280 px: a project's long title (349 px out of the card before) |
| `users-roles-1366-with-101.png` | Users & Roles at 1366 px with #101's Verification column |
