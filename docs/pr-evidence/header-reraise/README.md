# Header re-raise (#98 brought back on today's main, with the review's fixes): before and after

Real browser screenshots from our own headless Edge (live sites blocked), light theme, of LOCAL builds only:

| Folder | App (127.0.0.1:3041) | WordPress plugin (local WordPress, 127.0.0.1:8099) | Website header |
|---|---|---|---|
| `before/` | main `be5dea8` | robovalley-contribution 1.9.1 (main) | the local replica of the website's home page, as it is today |
| `after/` | this PR | robovalley-contribution 1.10.1 (this PR) | the same replica plus what 1.10.1 prints on every page |
| `compat/` | this PR | 1.9.1 (main) | the minutes between this PR's app deploy and the 1.10.1 upload |

The replica is a copy of the website's home page served locally, with the theme's files from the local WordPress; nothing of the
live site is loaded (the browser blocks it, so some of the page's own styles are missing below the header). Throw-away database and
accounts of the local test setup only.

| File | What it shows |
|---|---|
| `A1-website-signed-out-1440.png` | Signed out: before, the old grey "Sign In"; after, "Sign In" styled like "Contact Us" |
| `A2-website-sign-in-hover-1440.png`, `after/A2b-website-contact-us-hover-1440.png` | Sign In under the mouse (after: the same hover as Contact Us) |
| `A3-website-sign-in-focus-1440.png` | Sign In with the keyboard focus (after: a green ring) |
| `A4-website-*-avatar-1440.png`, `A5-website-*-menu-open-1440.png` | Signed in on the website: the first-letter avatar and its menu (a student; an administrator) |
| `A6-website-signed-out-390.png` | The phone header |
| `A7-portal-*-menu-open-1440.png` | The app's own header menu for a student, a teacher, a moderator and an administrator |
| `B0-dropdown-my-dashboard-landed-1440.png` | (after) "My dashboard" opens the portal's home (a student's Student Dashboard) |
| `B1-dropdown-my-contributions-landed-1440.png` | "My contributions": before, the website form's history; after, the portal's My Contributions |
| `B2-dropdown-contribute-landed-1440.png` | "Contribute" opens the Contribute form |
| `C1-form-empty-send-*.png`, `after/C2-*`, `after/C3-*`, `C-form-errors.gif` | Send with problems: after, every problem in red at its field, the list at the top, the page at the first one |
| `S1-sector-page-healthcare-1440.png` | A sector page: ONE "Contribute to this sector" (next to the heading), before and after |
| `compat/X1-form-1.9.1-with-new-app-1440.png` | Plugin 1.9.1's form, opened from a sector link (the Healthcare chip), sent through this PR's app |
| `compat/X2-student-portal-menu-1440.png` | A student's portal menu on this PR's app |
| `facts.json`, `compat/facts-compat.json` | The values below, read from the pages by the same scripts |

## Measured (`facts.json`)

| | Before (main + 1.9.1) | After (this PR + 1.10.1) |
|---|---|---|
| Website "Sign In" | the old widget's grey link (no border, 14 px) | 2 px green border, 5 px corners, 12 × 24 px padding, Rubik 500 16 px: the same as "Contact Us" |
| Hover / keyboard focus | green text / a dotted outline | white on green, like "Contact Us" / a green ring |
| The old account widget and its plain "My Profile" link | on the page | gone |
| The menu script on the website | none | `rv-header-menu.js?ver=1.10.1` from the app |
| Bootstrap loaded on the website by the menu | — | none (the page has no `window.bootstrap`); the menu still opens (its own dropdown) |
| Sign In's address on a page with `?utm_source=x&sector=healthcare` | — | comes back with `?sector=healthcare` only |
| A student's menu | My profile, My contributions, Contribute, Sign Out | My dashboard, My profile, My contributions, Contribute, Sign Out |
| "My dashboard" / "My contributions" open | — / the website form's history | `/dashboard` (Home) / `/my-contributions` (My Contributions) |
| A sector page's "Contribute to this sector" | 1 (field buttons: 0) | 1 (field buttons: 0) |
| Send with nothing filled in | — | "5 things need your attention before you can send", the focus on the first problem |

## The app deploy before the 1.10.1 upload (`compat/facts-compat.json`)

With this PR's app (menu script 1.2.0) and the website still on 1.9.1: a sector page has one button and no menu script (the theme's
header stays until the upload); the Contribute form 0.1.19 opens from `?sector=healthcare` with the Healthcare chip and sends a
contribution through the new app ("sent for review"); a student's portal shows the new menu.
