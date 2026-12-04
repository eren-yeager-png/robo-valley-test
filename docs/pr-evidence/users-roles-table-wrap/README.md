# Admin › Users & Roles: the table at 1280px (evidence)

**Before** = main `f371ff3b`, **after** = this branch. `*/users-roles-<width>.png` at 360, 768, 1280 and 1366 px, full page, light
colour scheme.

How they were made: the real admin layout and Users & Roles page, rendered on the server (`react-dom/server`) with the test
suite's in-process database (PGlite with every migration: moderators, sectors per moderator, role verification) and 22 made-up
people (the same names and addresses as the earlier local text-wrap check, including a very long name and a very long email).
The page links this checkout's own stylesheets in the app's order and uses the app's own fonts. Headless Edge showed it with no
network at all (local files only). No server, no database server. At 1280 px, before, the table is 72 px wider than its card:
the same number the earlier check measured on the running app, so the rendering matches.

| Width | Before: table vs card | After: table vs card | Emails broken inside a word (of 22), before → after | "Joined" lines, before → after |
|---|---|---|---|---|
| 360 px | scrolls inside its own box | scrolls inside its own box | 13 → 0 | 4 (broken inside the date) → 2 (date, time) |
| 768 px | scrolls inside its own box | scrolls inside its own box | 13 → 0 | 4 → 2 |
| **1280 px** | **1014 vs 942: 72 px too wide, scrolls; Verification cut off** | **942 vs 942: fits, no sideways scroll** | **20 → 0** | 1 → 2 (the time under the date) |
| 1366 px | 1028 vs 1028: fits | 1028 vs 1028: fits | 11 → 0 | 1 → 1 (unchanged) |

Examples at 1280 px: `e2e-member-` / `bboy@exampl` / `e.com` becomes `e2e-member-` / `bboy@` / `example.com`; the long address
breaks only after `.`, `@` and `_`. Nothing else on the page changes; the page never scrolls sideways at any width.
