# Sector pages: one "Contribute to this sector", the sector preselected, the website's other sectors

Real browser screenshots from our own headless Edge (live sites blocked), light theme, of LOCAL builds only:

| Folder | App (127.0.0.1:3041) | WordPress plugin (local WordPress, 127.0.0.1:8099) |
|---|---|---|
| `before/` | main `370f2ae`, built with `next build` | robovalley-contribution 1.9.0 (main) |
| `after/` | this PR, built the same way | robovalley-contribution 1.9.1 (this PR) |

Both sides use the same throw-away database. Its sectors include Healthcare (open) and leave out Construction and Infrastructure,
so the "not open" case shows too. A database built from the migrations gets Healthcare from migration 036. Signed in as the rig's
member for the form.

Edit (`E1`, `E2`, `facts-edit.json`): the same local app on both sides (this PR; its Edit API is the same as main's), with plugin
1.9.0 (form 0.1.17) before and 1.9.1 (form 0.1.19) after. For each side the rig's member files a contribution started from the
Healthcare page (`fromSectorPage`, as the form sends it), the rig's moderator asks for changes, and the member opens it with Edit on
the general Contribute page.

| File | What it shows |
|---|---|
| `A1-sector-page-healthcare-1440.png`, `-390.png` | The Healthcare sector page: before, the heading's button plus a button at the bottom of every field; after, the heading's button only |
| `A3-form-from-healthcare-heading-1440.png`, `-390.png` | The form opened from the heading's button: before, one fixed line "Sector · Healthcare"; after, a "Healthcare" chip in the open list |
| `A3-form-healthcare-plus-agriculture-1440.png` | (after) Agriculture & Dairy added: two chips |
| `A2-general-form-1440.png` | The general form: the list, nothing chosen |
| `A3-form-closed-sector-1440.png` | A sector that is not open: today's message, nothing chosen (unchanged) |
| `E1-edit-opened-1440.png`, `-390.png` | Edit of an item started from the Healthcare page and sent back by a moderator: before, its sector as fixed text "Sector · Healthcare" and no list; after, the list with a "Healthcare" chip |
| `E2-edit-sector-changed-1440.png` | (after) the member removed Healthcare and chose Education, then sent it |
| `before/facts.json`, `after/facts.json` | The values below, read from the pages by the same script |
| `before/facts-edit.json`, `after/facts-edit.json` | The Edit values below, read by the Edit script (and, after, what the app saved) |

## Measured on the pages (`facts.json`)

| | Before (main + 1.9.0) | After (this PR + 1.9.1) |
|---|---|---|
| "Contribute to this sector" a visitor sees on the Healthcare page | 4: the heading's, and one at the bottom of each of its 3 fields | **1**: the heading's |
| Field buttons (`.rv-contribute-btn--field`) | 3 | **0** |
| Form opened from the heading's button | the list hidden; one fixed line "Sector · Healthcare" | the list open; chip "Healthcare"; Healthcare ticked |
| ... after ticking Agriculture & Dairy | (not possible: no list) | chips "Agriculture & Dairy", "Healthcare" |
| General form (no sector in the link) | the list, nothing chosen | the list, nothing chosen |
| A sector that is not open (Construction and Infrastructure) | "The sector in the link you followed is not open for contributions right now, so none is chosen. Please choose a sector below." | the same message, nothing chosen |
| Edit of an item started from the Healthcare page (`facts-edit.json`) | fixed text "Sector · Healthcare"; the list hidden | the list open; chip "Healthcare"; Healthcare ticked |
| ... the member changes the sector and sends it | (not possible: no list) | chip "Education"; sent for review; the app then has: status `pending_review`, sectors `education`, started from a sector page: still `true` |

- The page source also holds the built-in Contribute form's own "Contribute to this sector" (`.rv-c2-sector-btn`), as in 1.9.0. It
  is hidden whenever the heading row is there (its fallback for a page where the heading row cannot be placed), so it is not counted
  above. Unchanged.
- "+ Contribution" is added to the sector bar by a must-use plugin that this local WordPress does not have, so it shows no such
  button. Its new link (no sector) is checked in `tests/cw-plugin.test.ts`.
- The heading's button goes through the app's `/contribute` with `sector=healthcare` and the page to come back to, on both sides.
