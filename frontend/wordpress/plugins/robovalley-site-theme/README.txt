RoboValley Site Theme 1.0.0
===========================

A dark theme for the website, with an Auto / Light / Dark switch at the bottom left of every page.

- Auto (the default) follows the visitor's device setting (light or dark).
- Light or Dark, picked with the switch, is remembered in that browser only (localStorage "rv-theme"). There is no cookie, and
  nothing is stored on the server or in the database.
- Light is the site exactly as it is today. Dark changes colours only: no sizes, spacing, layout, content or behaviour.
- Website pages only. Nothing is loaded in wp-admin, on the sign-in page, in the Elementor editor or its preview, in the
  Customizer preview, in feeds or in embeds.
- The app (the member portal) is a separate site and is not affected. It keeps following the device setting.

Where the switch sits on phones (narrower than 768px; 768px and up it is always 12px from the bottom left):
- 64px up, clear of the footer's "Copyright" line at the very bottom of a page.
- While the cookie notice (SureCookie) is open: just above it. While the home page's story card is open: just above it.
- While both are open, or on a screen too short to fit it above them (e.g. a phone held sideways): hidden until one closes.
  The offsets follow the notice's and the card's measured heights; if their text or design changes, recheck them (the tests
  in tests/site-theme-plugin.test.ts list the heights).


INSTALL
-------
1. WordPress admin > Plugins > Add New Plugin > Upload Plugin > choose robovalley-site-theme-1.0.0.zip > Install Now.
2. Activate.
3. LiteSpeed Cache: add the exclusions below, then LiteSpeed Cache > Toolbox > Purge All.
4. Open the website signed out, in a private window: the switch is at the bottom left. Pick Dark, reload: still dark, with no flash
   of the light page. Pick Auto: it follows the device again.

There is nothing to configure.


LITESPEED CACHE (do this once)
------------------------------
Why: the theme is applied by a tiny script at the very top of <head>, before the page is painted. If LiteSpeed defers or delays it,
visitors who chose Dark see a flash of the light page first. And LiteSpeed's "unique CSS" is built from a page where dark is off, so
it would leave the dark rules out.

The page cache itself is safe without any change: the saved choice is never in the page's HTML (only the visitor's browser knows
it), so the cached page is the same for everyone, and one visitor's choice can never be served to another.

The script already carries data-no-optimize="1" and data-no-defer="1", which LiteSpeed respects. Add these as well, so a later
setting change can't catch it:

  LiteSpeed Cache > Page Optimization > JS Settings
    - JS Excludes ...................................... rv-site-theme
    - JS Deferred / Delayed Excludes ................... rv-site-theme
      (one entry per line; it matches the script's id "rv-site-theme-early" and the file site-theme.js)

  LiteSpeed Cache > Page Optimization > CSS Settings
    - CSS Excludes ..................................... robovalley-site-theme/assets/site-theme.css
    - UCSS File Excludes and Inline .................... robovalley-site-theme/assets/site-theme.css

  LiteSpeed Cache > Page Optimization > Tuning - CSS
    - UCSS Selector Allowlist .......................... data-rv-theme
                                                         rv-theme-switch
    - CCSS Selector Allowlist .......................... data-rv-theme
                                                         rv-theme-switch

  Then: LiteSpeed Cache > Toolbox > Purge All.

Check: view the page source (Ctrl+U) and search for rv-site-theme-early. It must be a plain <script> near the top of <head>, not
type="litespeed/javascript" and not moved to the bottom.


TURN IT OFF
-----------
Plugins > RoboValley Site Theme > Deactivate, then LiteSpeed Cache > Toolbox > Purge All.

The site is then exactly as before: no switch, no script, no stylesheet, no attribute on the page. A visitor's saved choice stays
in their browser but nothing reads it any more. Delete the plugin to remove its files; it stores nothing, so there is nothing else
to clean up (uninstall.php deletes nothing on purpose).

A developer can also switch it off on chosen pages with the filter rv_site_theme_enabled (return false).


WHAT STAYS LIGHT IN DARK MODE, AND WHY
--------------------------------------
- The header bar (logo, menu, Sign In, avatar menu): the logo image has the header's light green baked into it, so a dark bar
  would show the logo as a light box. The header's dark look comes in a follow-up, after the header pull request (#115) is merged,
  together with a logo made for a dark background. Sign In's colour variables are already set (to today's colours).
- The RV Sector Bar (the sector tabs and pills under the header): its grey tab and link colours are fixed with !important, and that
  grey can't be readable on a dark background.
- The "Contribute to this sector" button: white with green text, fixed with !important. It stays readable on the dark page.
- Form fields of the theme and of other plugins (inputs, drop-downs, text areas): left exactly as they are. The RoboValley
  Contribute form's own fields do turn dark (its radio buttons and check boxes too, so an empty one doesn't look chosen).
- RV Listings cards and notes, and Find a Service: they draw their own white boxes with fixed colours, so they stay light as
  whole blocks, with their own dark text.
- Light chips and badges that carry their own dark text (difficulty badges on Projects, notices): readable as they are.
- Photos, illustrations, the logo, map tiles and video embeds are never changed.


COLOURS
-------
Dark: page #0f1a17, cards #15231f, tints #1b2e27, lines #2b3f38, text #e7efeb, headings #f1f6f3, secondary text #a7bab2, brand text
#6cc9a3, links #7fd14a (hover #9be06c). Filled brand buttons keep #17694f with white text. Every text pair meets WCAG AA (4.5:1)
or better; the switch buttons are 44px.

The light colours of the theme's own buttons and form fields are repeated in site-theme.css (to keep them as today inside the dark
page). If the Astra global colours are changed in the Customizer, update those few values too.
