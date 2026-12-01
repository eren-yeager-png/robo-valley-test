# Student Dashboard: before and after

Real browser screenshots from our own headless Edge (live sites blocked), light theme, of LOCAL builds only: the app on 127.0.0.1 and
a throw-away database with made-up data. Signed in as the sample student "Ananya Reddy" (Class 11–12) from
`scripts/seed-student-demo.mjs`.

| Folder | Code |
|---|---|
| `before/` | main, commit `f110a77`, built in a throw-away worktree with `next build` |
| `after/` | this PR, built the same way |

Both sides use the same database. It is at migration 034 with the student sample data; the code on main simply does not read those
tables. Same file name = same page and width: `-1440` desktop, `-390` phone (full page).

| # | Page | Before (main) | After (this PR) |
|---|---|---|---|
| 1 | Home | account cards, four "Not available yet" tiles, "A full activity feed needs an activity log, which doesn't exist yet", a collapsed prototype sample | summary cards, "Your progress" (12-week heatmap, steps per week, days active per week, learning progress), recent activity, quick links |
| 2 | Projects | "Nothing to show here yet" and "What it needs before it can show real data: projects, project_steps…" | projects for the class with the kit check, steps to tick, progress and status |
| 3 | Mentors | the same placeholder | assigned mentors and "How to reach your mentor" |
| 4 | Clubs & teams | the same placeholder | current clubs and teams (Captain, achievement, coming up, activities, certificate) and "Earlier" |
| 5 | Competitions | the same placeholder | upcoming, taking place now and completed, with the published result and the certificate |
| 6 | Portfolio & certificates | the same placeholder | certificates (Download), finished projects, work samples, documents |
| 7 | Sectors | unchanged | unchanged |
| 8 | My Contributions | unchanged | unchanged (this sample student has sent no ideas) |
| 9 | Notifications | account notices and "What it needs: a notifications table…" | "Coming up", "Updates", account notices |
| 10 | Profile & settings | the student's questions under "About you" | the same questions under "Academic details" |

The `-390` files show the phone layout (the sidebar is the existing drawer behind "Menu").

## "My profile" in six portals

`my-profile-<portal>-1440.png`: the header menu opened in the Student, Teacher, Parent, Contributor (a mentor), Moderator and Admin
portals, on both builds. `my-profile-check.json` counts the links on each page:

- `plain` is the number of `<a>` with no class whose text is "My Profile": **0 in every portal, before and after**. None of our
  pages ever rendered it. The plain link comes from the website's Astra "HTML 1" header element, which is WordPress content.
- `menu` is the header menu's own item (`a.dropdown-item.rv-hm-item`, "My profile"): there for the student, teacher, parent,
  contributor and admin. The moderator's menu has never had one (Review queue and Sign Out only). That is listed under "Found, not
  changed" in the PR.
