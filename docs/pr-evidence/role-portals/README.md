# Role portals (PR #101): before and after screenshots

- **Before:** main be5dea8, built with `next build` and served locally.
- **After:** this branch 38af299, built the same way.

Both builds had `DEMO_MODE` off. Each app runs on 127.0.0.1 against the same throw-away Postgres container, with the same seeded
data:

- every migration through 036, 035 included (main's code ignores the two new columns);
- the contribution workflow's demo accounts;
- the role portals' demo accounts (`scripts/seed-role-portals-demo.mjs`).

Nothing touched a shared or live database. The website pages are a local copy of the WordPress site (127.0.0.1:8099). The browser is
headless Edge through `tools/contribution-e2e/lib/browser.mjs`, whose gate blocks the live hosts, `*.vercel.app` and `*.neon.tech`.
The theme is dark (the Member portal's current theme).

Sizes:

- desktop: 1366 × 900, full page unless the name says otherwise;
- phone: 390 × 844.

`_shots-before.txt` and `_shots-after.txt` list every shot with its address and page title, every sign-in with where the sign-in API
sent that account, and any browser errors (none on the branch; main's app logs a 404 for /favicon.ico).

## Pixel comparison (same name in both folders)

24 pairs, compared pixel by pixel (identical = the same size and every pixel equal; otherwise the share of pixels that
differ and the box they are in):

- **Identical (4):** `join.png`, `landing-signed-out.png`, `login.png`, `parent-home-phone.png`.
- **Different (20):** each one only where this PR adds something: the header's "View website", the portal's name,
  the line, Contribute and the count in the sidebar, the Home additions (the Student's after the Student Dashboard's Home), the
  Admin's Overview line and Verification column, the Moderator's three sidebar items, and the Parent's and Student's drawer
  additions.

```
DIFFERENT  admin-overview-phone.png: 0.3% of pixels, inside (184, 12, 322, 53)
DIFFERENT  admin-overview.png: size 1366x1653 -> 1366x1996
DIFFERENT  admin-users-scrolled-right.png: 6.4% of pixels, inside (27, 12, 1334, 900)
DIFFERENT  admin-users.png: size 1366x2812 -> 1366x3337
DIFFERENT  contributor-home.png: size 1366x1086 -> 1366x1312
DIFFERENT  contributor-my-contributions.png: 2.5% of pixels, inside (14, 11, 1172, 560)
DIFFERENT  contributor-sectors.png: 2.5% of pixels, inside (14, 11, 1172, 560)
DIFFERENT  home-teacher-phone.png: size 390x1837 -> 390x2384
DIFFERENT  moderator-moderation-phone.png: 0.3% of pixels, inside (184, 12, 322, 53)
DIFFERENT  moderator-moderation.png: 0.3% of pixels, inside (27, 12, 1336, 297)
DIFFERENT  parent-home.png: 1.5% of pixels, inside (14, 11, 1194, 560)
DIFFERENT  parent-phone-menu-open.png: 7.3% of pixels, inside (14, 77, 285, 617)
DIFFERENT  parent-section-my-child.png: 1.8% of pixels, inside (14, 11, 1194, 560)
DIFFERENT  student-home-phone.png: size 390x2404 -> 390x2917
DIFFERENT  student-home.png: size 1366x1744 -> 1366x1993
DIFFERENT  student-phone-menu-open.png: 7.6% of pixels, inside (14, 77, 285, 663)
DIFFERENT  student-section-projects.png: 1.9% of pixels, inside (14, 11, 1211, 606)
DIFFERENT  teacher-home.png: size 1366x1086 -> 1366x1312
DIFFERENT  teacher-section-lesson-plans-phone.png: 25.9% of pixels, inside (0, 20, 390, 492)
DIFFERENT  teacher-section-lesson-plans.png: 2.0% of pixels, inside (14, 11, 1189, 652)
```

The after set also has pages main does not have: Role verification, the pending Homes, the Moderator's three pages, the signed-in
landing page (the website opens, no bounce) and every new role's Home on desktop and phone.

## What to look at

- **Unchanged (identical):** the landing page, Join and sign-in.
- **Student (phase 6):**
  - `student-home`: the Student Dashboard's Home, unchanged, then "Your first month" and "What you get";
  - `student-section-projects`: the Student Dashboard's own page, unchanged, inside the portal's shell (Learner portal, Contribute,
    the count, "View website");
  - `student-home-phone` and `student-phone-menu-open`: the Student Dashboard's Menu stays, and the additions sit in its drawer.
- **Parent on a phone:** `parent-home-phone` is identical, because main's Menu stays. `parent-phone-menu-open` shows the additions
  inside main's drawer: the portal name, the line before the shared items, the count, Contribute and "View website".
- **Teacher (one of the 10 new roles):**
  - `teacher-home`: main's Home, then "Your first month" and "What you get";
  - `teacher-section-lesson-plans`: main's page, unchanged, inside the portal's shell;
  - the phone shots show the sidebar as a row.
- **Admin:** `admin-overview` adds the "Awaiting role verification" line. `admin-users` adds the "Verification" column at the end.
  `admin-role-verification` and `admin-role-verification-after-approval` show the new page before and after the Admin approves the
  pending College partner.
- **Moderator:** the three added sidebar items and their pages; Moderation itself is unchanged.
- **Pending verification:** `pending-home-trainer` and `pending-home-college` show the "being checked" Home with only the shared
  items.
- **Every new role's Home:** `home-<role>-desktop` and `home-<role>-phone`.
