# Contribute buttons by role: before and after

Real browser screenshots from our own headless Edge, light theme. They show the local throw-away WordPress site (port 8099, Astra
theme, a Robots by Sector page) and the local app (port 3041), with made-up people and data only.

How they were made (30-11-2026):

| Folder | Code |
|---|---|
| `before/` | main, commit `9889d70` (#92-#94 merged), built in a throw-away worktree with `next build`; the website ran plugin robovalley-contribution **1.7.0** (main's) |
| `after/` | this PR, commit `85c07eb`, built the same way; the website ran plugin robovalley-contribution **1.8.0** (this PR's) |

- **The data:** both apps used the same throw-away database at migration 031, with the made-up administrator, moderator (flag set) and
  member, and the sectors Agriculture & Dairy, Education and Healthcare.
- **The sector bar:** the website carried the real `rv-contribute-button` must-use plugin (unchanged) and a test-only stand-in for
  the sector bar it attaches to.
- **Each screenshot:** the person signs in to the app (or not), opens the Agriculture & Dairy sector page, follows "+ Contribute to
  this sector" exactly as a click would, and the screenshot shows where they land after every redirect.
- **A pair** is the same person and viewport (1440 px desktop, or 390 px phone at 844 px tall) in both folders, under the same file
  name.

What the pairs show:
- **Administrator.** Before: the website form, which says "You are signed in to RoboValley as an administrator or moderator. Reviewers
  do not send contributions". After: Admin › Sector Forms, on Agriculture & Dairy.
- **Moderator.** Before: the same message. After: Moderation, on Agriculture & Dairy.
- **Member.** The same Contribute form with the sector, before and after (the flow is unchanged).
- **Signed out.** Before: the form. After: the app's sign-in page, which keeps the way back to `/contribute`.

The same checks also ran for every field's button and the sector bar's "+ Contribution", in the same browser run, with the same
results. They are not shown here, to keep the folder small; the end-to-end checks R1-R6 in the PR cover them.

| Screen | Before | After | Viewport |
|---|---|---|---|
| Administrator follows the sector header button | `before/admin-header-1440.png` | `after/admin-header-1440.png` | 1440 px (desktop) |
| Administrator follows the sector header button | `before/admin-header-390.png` | `after/admin-header-390.png` | 390 px (mobile) |
| Moderator follows the sector header button | `before/mod-header-1440.png` | `after/mod-header-1440.png` | 1440 px (desktop) |
| Moderator follows the sector header button | `before/mod-header-390.png` | `after/mod-header-390.png` | 390 px (mobile) |
| Member follows the sector header button | `before/member-header-1440.png` | `after/member-header-1440.png` | 1440 px (desktop) |
| Member follows the sector header button | `before/member-header-390.png` | `after/member-header-390.png` | 390 px (mobile) |
| Signed out, follows the sector header button | `before/signed-out-header-1440.png` | `after/signed-out-header-1440.png` | 1440 px (desktop) |
| Signed out, follows the sector header button | `before/signed-out-header-390.png` | `after/signed-out-header-390.png` | 390 px (mobile) |

Unpaired files (3; 8 pairs): the sign-ins after a signed-out click exist only after this PR: before it, the button opened the website form and there was no sign-in step on the way.

- `after/signed-out-then-member-1440.png` (Signed out, then signs in as a member, 1440 px (desktop))
- `after/signed-out-then-admin-1440.png` (Signed out, then signs in as an administrator, 1440 px (desktop))
- `after/signed-out-then-mod-1440.png` (Signed out, then signs in as a moderator, 1440 px (desktop))
