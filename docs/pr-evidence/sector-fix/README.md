# Sector pages: one "Contribute to this sector", the sector preselected, the website's other sectors

Real browser screenshots from our own headless Edge (live sites blocked), light theme, of LOCAL builds only:

| Folder | App (127.0.0.1:3041) | WordPress plugin (local WordPress, 127.0.0.1:8099) |
|---|---|---|
| `before/` | main `370f2ae`, built with `next build` | robovalley-contribution 1.9.0 (main) |
| `after/` | this PR, built the same way | robovalley-contribution 1.9.1 (this PR) |

Both sides use the same throw-away database. Its sectors include Healthcare (open) and leave out Construction and Infrastructure,
so the "not open" case shows too. On production, Healthcare comes from migration 036. Signed in as the rig's member for the form.

| File | What it shows |
|---|---|
| `A1-sector-page-healthcare-1440.png`, `-390.png` | The Healthcare sector page: before, the heading's button plus a button at the bottom of every field; after, the heading's button only |
| `A3-form-from-healthcare-heading-1440.png`, `-390.png` | The form opened from the heading's button: before, one fixed line "Sector · Healthcare"; after, a "Healthcare" chip in the open list |
| `A3-form-healthcare-plus-agriculture-1440.png` | (after) Agriculture & Dairy added: two chips |
| `A2-general-form-1440.png` | The general form: the list, nothing chosen |
| `A3-form-closed-sector-1440.png` | A sector that is not open: today's message, nothing chosen (unchanged) |
| `before/facts.json`, `after/facts.json` | The values below, read from the pages by the same script |

## Measured on the pages (`facts.json`)

| | Before (main + 1.9.0) | After (this PR + 1.9.1) |
|---|---|---|
| "Contribute to this sector" a visitor sees on the Healthcare page | 4: the heading's, and one at the bottom of each of its 3 fields | **1**: the heading's |
| Field buttons (`.rv-contribute-btn--field`) | 3 | **0** |
| Form opened from the heading's button | the list hidden; one fixed line "Sector · Healthcare" | the list open; chip "Healthcare"; Healthcare ticked |
| ... after ticking Agriculture & Dairy | (not possible: no list) | chips "Agriculture & Dairy", "Healthcare" |
| General form (no sector in the link) | the list, nothing chosen | the list, nothing chosen |
| A sector that is not open (Construction and Infrastructure) | "The sector in the link you followed is not open for contributions right now, so none is chosen. Please choose a sector below." | the same message, nothing chosen |

- The page source also holds the built-in Contribute form's own "Contribute to this sector" (`.rv-c2-sector-btn`), as in 1.9.0. It
  is hidden whenever the heading row is there (its fallback for a page where the heading row cannot be placed), so it is not counted
  above. Unchanged.
- "+ Contribution" is added to the sector bar by a must-use plugin that exists on the live site only, so this local WordPress has no
  such button. Its new link (no sector) is checked in `tests/cw-plugin.test.ts`.
- The heading's button goes through the app's `/contribute` with `sector=healthcare` and the page to come back to, on both sides.
