# Header "Sign In" and avatar, dropdown links, Contribute form errors: before and after

Real browser screenshots from our own headless Edge (live sites blocked), light theme, of LOCAL builds only:

| Folder | App (127.0.0.1:3041) | WordPress plugin (local WordPress, 127.0.0.1:8099) |
|---|---|---|
| `before/` | main, commit `f110a77`, built with `next build` | robovalley-contribution 1.9.0 (main) |
| `after/` | this PR, built the same way | robovalley-contribution 1.10.0 (this PR) |

- **The website (A1–A6):** a local replica of the live home page, saved on 12-11-2026 and served on 127.0.0.1:8098. The theme files
  come from the local WordPress (the same Astra), the logo is a drawn stand-in, and every other file of the live site is blocked.
  `after` adds exactly what plugin 1.10.0 prints on every page.
- **The portals (A7, B) and the Contribute form (C):** the local app and the local WordPress, on a throw-away database with made-up
  people. The form is the plugin's built-in Contribute form, on the local WordPress's Contribute page.
- Rubik is not loaded in this browser, so both buttons are drawn in the same fallback font (Arial). On the site both use Rubik.

## Files

| File | What it shows |
|---|---|
| `A1-website-signed-out-1440.png` | The header for a visitor: before, a grey "Sign In" without a border; after, the outlined green "Sign In" next to "Contact Us" |
| `A2-website-sign-in-hover-1440.png` | "Sign In" under the mouse |
| `A2b-website-contact-us-hover-1440.png` | (after) "Contact Us" under the mouse, to compare the two hovers |
| `A3-website-sign-in-focus-1440.png` | "Sign In" reached with Tab from "Contact Us": before a dotted outline, after the green ring |
| `A4-website-student-avatar-1440.png` | Signed in as a student: before the grey user icon, after the green circle with "N" (Neha Sharma) |
| `A5-website-student-menu-open-1440.png` | Its menu: before the old widget's own menu (Dashboard / My Profile / Logout); after the app's menu |
| `A4/A5-website-admin-…` | (after) An administrator: the admin dashboard's avatar (navy, orange star) and the admin menu |
| `A6-website-signed-out-390.png` | A phone: "Sign In" with the smaller padding, next to the menu button |
| `A7-portal-<role>-menu-open-1440.png` | The header menu in the Student, Teacher, Moderator and Admin portals |
| `B1-dropdown-my-contributions-landed-1440.png` | Where "My contributions" in the student's menu leads |
| `B2-dropdown-contribute-landed-1440.png` | Where "Contribute" leads |
| `C1-form-empty-send-1440.png`, `-390.png` | The Contribute form after "Submit for Review" with nothing filled in (desktop, phone) |
| `C2-form-wrong-values-1440.png` | (after) A 2-letter title, a short description, a link without https:// and no sector |
| `C3-form-title-fixed-1440.png` | (after) The title corrected: its message and its line in the list are gone at once |
| `C-form-errors.gif` | (after) "Submit for Review" at the bottom of an empty form: the page moves up to the first problem |
| `before/facts.json`, `after/facts.json` | The values below, read from the page by the same script |

## Measured on the page (`facts.json`)

**A. "Sign In" next to "Contact Us"** (computed styles):

| | Before: old "Sign In" | After: "Sign In" | "Contact Us" (theme) |
|---|---|---|---|
| Border | none | 2px solid rgb(55, 122, 0) | 2px solid rgb(55, 122, 0) |
| Corners | 6px | 5px | 5px |
| Padding | 9px 14px | 12px 24px | 12px 24px |
| Font | 400 14px | 500 16px | 500 16px |
| Height | 46.0px | 48.8px | 48.8px |
| Colours | dark grey on grey (#f2f2f2) | green on white | green on transparent |
| Under the mouse | green text on grey | white on rgb(47, 106, 0), border rgb(47, 106, 0) | white on rgb(47, 106, 0), border rgb(47, 106, 0) |
| Transition | 0.2s linear | 0.2s linear | 0.2s linear |
| Keyboard focus | dotted outline | ring: 3px white + 6px rgba(55, 122, 0, 0.6) | (theme) |

- After: the page loads `rv-header-menu.js?ver=1.10.0` from the app, and the old widget (`.rv-account-corner`) is gone.
- "Sign In" opens the app's sign-in page with `returnTo=<this page>`. Before, it had no `returnTo`.
- Signed in (after): the student's button is `aria-label="Account menu for Neha Sharma"` and `title="Neha Sharma"`, with the letter
  "N". The administrator's is "Account menu for Admin Office" with "A".
- Plain "My Profile" links on the page: 1 before (in the old widget), **0 after**. The menu's own "My profile" item stays.
- The portals' header menu was already the shared one. After, the button also has the full-name tooltip. The "My contributions"
  count now includes the new workflow's ideas: 4 → 7 for the teacher. For the student, 18 is exactly what My Contributions lists
  ("18 of 18").

**B. The dropdown links** (student):

| Item | Before | After |
|---|---|---|
| My contributions | the website's `/contribute-now/#history-title` | the app's `/my-contributions`: the sidebar's "My Contributions" is highlighted |
| Contribute | the website's `/contribute-now/` | the app's `/contribute`, which sends a member on to the Contribute form |

**C. "Submit for Review" with nothing filled in:**

| | Before | After |
|---|---|---|
| The list at the top | none | "⚠ 5 things need your attention before you can send", 5 links |
| Fields marked (`aria-invalid="true"`) | 0 | 13 controls in 5 fields |
| Focus | the first question, at the top edge of the window, with nothing red | the first question (the first problem), in the middle of the window with the list above it |

With wrong values (C2): "Title must be at least 5 characters", "Description must be at least 10 characters", "Please enter a
valid link (it starts with https:// or http://)" and "This field is not completed yet" for Sectors. After the title is fixed (C3),
three remain.
