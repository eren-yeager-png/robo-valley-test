RoboValley Contribution - WordPress plugin, version 1.10.4

WHAT IT IS
The website part of the Contribution Publishing Workflow: the "Share Your Idea" form and the public "Community Ideas" page.
A thin shell: the screens are plain HTML, CSS and JavaScript (no Bootstrap, no framework), and every idea lives in the RoboValley
app's database. This plugin has no database tables and no WordPress roles. The Moderator Workspace and the Admin Approval
Dashboard (with the Publish Preview) are pages of the app's admin portal, not WordPress pages.

ONE PLUGIN (1.7.0): the current Contribute form, until 1.6 the separate plugin "RoboValley Contribution (v2)" (rv-contribution-v2),
is built in (folder rv-contribution-v2/ inside this plugin, the same files). It serves the Contribute pages exactly as before, with
the same wp-config.php settings (RV_CONTRIBUTION_V2, RV_CONTRIBUTION_APP_URL, RV_CONTRIBUTION_PAGES, RV_CONTRIBUTE_PUBLIC,
RV_CONTRIBUTION_SECTOR_PARENT), until the switch-over below is turned on. It stores nothing in the database, so nothing is migrated.

NEEDS
  * The RoboValley app with database migrations 027 and 028 applied (before 027 the pages say they are not available yet).
  * The app address the current Contribute form already uses: RV_CONTRIBUTION_APP_URL in wp-config.php (or the
    robovalley_api_base option of the RoboValley Landing plugin). Nothing new to set.
  * WordPress 6.4 or newer, PHP 7.4 or newer.

WHAT IT DOES ON ACTIVATION (and whenever its version changes)
  * Creates, if missing, two PRIVATE pages (visible to WordPress administrators only):
      Share Your Idea   /share-your-idea/   [rv_contribution_form]
      Community Ideas   /community-ideas/   [rv_community_ideas]
    A page that exists is never changed or duplicated; an existing page at the same address is used only if it already holds the
    plugin's shortcode.
  * Its stylesheet and script load only on pages that hold its shortcodes, with ?ver=<plugin version>.
  * Its pages are never cached (DONOTCACHEPAGE and no-cache headers), so LiteSpeed and other caches always serve them fresh.

"CONTRIBUTE TO THIS SECTOR" ON EVERY SECTOR HEADING (on as soon as the plugin is active)
  Every sector heading shows "+ Contribute to this sector" (1.9.0), in BOTH sections: Robots by Sector and the RoboValley Directory.
    * Sector pages: a page the RV Sector Bar links a sector to (its tab decides the section), or any child page of a section's page
      (RV_CONTRIBUTION_SECTOR_PARENT, default robots-by-sector; RV_CONTRIBUTION_DIRECTORY_PARENT, default robovalley-directory). The
      page title gets the button.
    * Pages that list sectors: a section's page itself. Every sector's heading on it gets its own button: a heading that reads the
      sector's name, links to the sector's page, or is marked with the class rv-sector-heading or data-rv-sector-heading="<slug>"
      (more selectors: the rv_contrib_heading_selectors filter).
    * Sectors published later are covered at once (decided on the server for each page; nothing to configure).
  THE heading row (one component, .rv-contribute-btn): the heading and its grey description on the left, the outlined button (white,
  green border, green bold text, a "+" icon, 8px corners, light green on hover) on the right, vertically centred; long names wrap;
  on phones the button goes below the description at full width. 1.9.1: it is the ONLY one on a sector page (the fields no longer
  get a button of their own). For every visitor and every role. The button goes through the app's /contribute address, which
  routes by role: administrators to Admin > Moderation (that sector), moderators to Moderation (their sectors), members to the
  contribute flow that is live (the current form; "Share Your Idea" once switched over) with the sector chosen (source=directory
  from the Directory), signed-out visitors to sign in first; the visitor can come back to the page afterwards. In the form the
  sector is a chip in the normal list, so more sectors can be added (1.9.1, built-in form 0.1.19).
  WHERE IT LIVES (do not remove): sector-buttons.php (the_content at PHP_INT_MAX - 10, the script and stylesheet, a fallback that
  prints them if another plugin dequeued them) and assets/js/rv-sector.js + assets/css/rv-sector.css (generated from public/cw in the
  app's repository). The script puts the heading's button back after any change to the page (a MutationObserver), so new sectors
  get theirs automatically.
  Other pages can be made sector pages with the rv_contrib_sector_slug filter (rv_contrib_sector_group: their section), and the
  sectors a list page shows can be changed with rv_contrib_sector_list.
  THE SECTOR BAR (RV Sector Bar plugin): its "+ Contribution" button (the rv-contribute-button must-use plugin) and, since 1.9.0, its
  "+ Suggest a field" in each tab go through the app's /contribute too (a Suggestion, with the page's sector, and source=directory in
  the RoboValley Directory tab). 1.9.1: "+ Contribution" opens the form with no sector chosen. "+ Add new field" (the bar's own editor, for WordPress administrators) is not changed.
  The header button cannot be turned off. (The "Fields without the button" setting no longer changes the website's pages: since
  1.9.1 no field there has a button.) The current form's own header button (when it is on) is
  replaced by this one on these pages.
  Long words and addresses wrap inside the cards, and wide tables scroll sideways inside their card.

THE SWITCH-OVER (one setting, OFF by default)
  Settings > Contribution workflow > "Switch over to the new contribution workflow".
  ON:  both pages become public; the current form's pages (contribute-now, contribution, contributor, or the slugs in
       RV_CONTRIBUTION_PAGES; never a contact page) redirect to "Share Your Idea" with 301, keeping ?sector= (the redirect is sent
       with Cache-Control: no-store, so switching off takes effect at once); the "Contribute to this sector" button on the sector
       pages opens the new form.
  OFF: exactly today's behaviour: the two pages are private again, no redirect, the button as the current form prints it.
  Deactivating this plugin is a full undo as well (its pages go back to private).
  Purge the site cache after changing the setting.

FIELDS ADDED BY OTHER PLUGINS
  A section another plugin adds to a sector page is a field like any other: it gets its button (data-rv-field="<id>" makes sure).
  1.6.0-1.8.0 also sent other plugins' fields and their state to the app's admin Plugins page; 1.9.0 removed that page and that
  reporting (the app turned those fields into normal fields). rv_contribution_register_fields() still exists and does nothing, so a
  plugin that calls it keeps working.

SETTINGS VERSION
  The settings this plugin keeps are versioned (option rvd_db_version, 2 since 1.6.0). They are brought up to date on activation and,
  when the stored version is older, on the next page load (an update copied in by FTP or a host's updater): nothing to run by hand.
  The plugin has no WordPress tables.

INSTALL OR UPDATE
  WordPress > Plugins > Add New Plugin > Upload Plugin > robovalley-contribution-<version>.zip
  (choose "Replace current with uploaded" when updating), Activate, then purge all caches.
  From the two separate plugins (1.6 and "RoboValley Contribution (v2)"): upload this ONE ZIP over RoboValley Contribution. While
  the separate form plugin is still active it keeps serving the form and the built-in copy waits (the two never run together); the
  next admin page you open switches the separate plugin off once and a notice says so. You may then delete it. Nothing else to do.
  Deactivating this plugin switches off everything it does, the Contribute form included. To go back: upload the previous ZIPs of
  both plugins ("Replace current with uploaded") and activate RoboValley Contribution (v2) again.

UNINSTALL
  Keeps everything by default: the ideas, the fields and every contribution live in the app and are never touched from WordPress. Only when RV_CONTRIB_UNINSTALL_DELETE is defined as true in wp-config.php are this plugin's own
  options removed. Pages are never deleted automatically.

CHANGELOG
  1.10.4 Phones 421-544px wide: the phone Sign In (the fallback's and the RoboValley menu's own) keeps the theme's 92x42px button,
         and an invisible tap area makes it 48px tall (92x48px) without changing how anything looks. It grows only up and down, so
         it never reaches the logo or the menu button. Nothing else changes. Purge LiteSpeed (Purge All) after uploading.
  1.10.3 The header Sign In can never go missing. (1) The RoboValley header menu is used only with a usable app address: when
         RV_CONTRIBUTION_APP_URL (or the robovalley_api_base option) is missing or is this website's own address, the theme's own
         account control stays as it was, and administrators (only them, in wp-admin) get a warning with the value to set, e.g.
         define( 'RV_CONTRIBUTION_APP_URL', 'https://app.<this domain>' ); (2) If the app's header script does not load (404, the
         app is down, a blocker) or draws no menu, a plain "Sign In" styled like "Contact Us" takes its place, opens the app's /login
         and comes back to the page (keeping ?sector=). It is transparent like "Contact Us" (no white fill; its colours are CSS
         variables --rv-signin-color/-bg/-border/-hover-color/-hover-bg a site theme can set). (3) Small phones (420px and below):
         the phone Sign In (this fallback and the RoboValley menu's own) takes no width in the theme's header row and sits between
         the logo and the menu button: a short "Sign In" from 360px, a person icon below. The header fits the screen exactly from
         320px up; the logo, the menu button and "Contact Us" are untouched. An invisible tap area makes it easy to tap without
         changing how it looks: 76x48px for "Sign In", 44x48px for the icon, ending where the menu button starts (never over it);
         clear of the logo from 323px up, over the logo's last 2px at 320px (1px at 321px). The sector pages' script and stylesheet are
         unchanged: one "Contribute to this sector", next to the heading. Purge LiteSpeed (Purge All) after uploading.
  1.10.2 Long text stays inside its box: a long word, a photo's file name, a link or an email address wraps onto the next line instead
         of sticking out of its card, field, table cell or dialog, on the website's contribution screens (Community Ideas and the portal
         screens, whose stylesheet now ends with the shared rules) and in the built-in Contribute form (0.1.21: a photo's file name in
         its row no longer makes the page scroll sideways). ONE set of rules, shared with the app (rv-text-wrap.css, a copy of the app's
         public/cw/text-wrap.css); every rule is namespaced, so the theme and other plugins are untouched. The sector pages' script and
         stylesheet are unchanged: one "Contribute to this sector", next to the heading. Purge LiteSpeed (Purge All) after uploading.
  1.10.1 1.10.0's header account menu and red field errors, now on top of 1.9.1: a sector page keeps ONE "Contribute to this sector"
         (next to its heading), it preselects its sector as a chip, "+ Contribution" opens the form with nothing chosen, and Edit shows
         the sector list. The built-in Contribute form is 0.1.20 (0.1.18's error display with 0.1.19's sectors). Also new: members get
         "My dashboard" in the menu (their portal home: a student's Student Dashboard); on the website the menu never loads Bootstrap
         (its own dropdown instead, so the site's and its plugins' scripts are left alone); the header's Sign In keeps the Contribute
         form's chosen sector; a problem in one reference link of "Share Your Idea" is shown at that link's row; the app's answer
         about a photo's description is shown at that photo. Purge LiteSpeed (Purge All) after uploading.
  1.10.0 (uploaded once on 01-12-2026, then replaced by 1.9.0 again; superseded by 1.10.1) The header account menu on EVERY page of the website: the app's shared rv-header-menu.js (the menu every portal of the
         app shows), loaded from the app with this plugin's version, deferred, marked so LiteSpeed neither delays nor combines it.
         Visitors get "Sign In" styled exactly like the theme's "Contact Us" button (same border, corners, padding, font, hover and
         transition; a green keyboard focus ring); signed-in people get the avatar with the first letter of their name (the
         Student dashboard's green avatar; administrators the admin dashboard's) and the same menu as in the app. "My contributions"
         now opens the portal's My Contributions page and "Contribute" the contribute form (both through the app). The theme's old
         account widget (.rv-account-corner in Astra's "HTML 1": a grey "Sign In", a grey user icon, its own Dashboard / My Profile /
         Logout menu) is hidden from the first paint and taken out of the page. Not in the Customizer's preview.
         The Contribute forms show every problem in red at its own field, with a list at the top that links to each one, and move to
         the FIRST problem after Send (the built-in Contribute form 0.1.18 and "Share Your Idea"; the shared error display
         rv-field-errors.js/.css). Purge LiteSpeed (Purge All) after uploading.
  1.9.1  A sector page has ONE "Contribute to this sector": the one next to its heading. The button the script added at the bottom
         of every field (the one inside "If you work in this field") is gone, and the script that keeps the heading's button in place
         no longer puts it back. That button opens the Contribute form with its sector chosen as a chip in the normal list, where
         more sectors can be added (the built-in form 0.1.19; it used to be one fixed line). "+ Contribution" in the sector bar opens
         the form with no sector chosen. Edit (Changes requested) shows the same list for every contribution, so a member can change
         the sectors a moderator asked about (it used to be fixed text for one started on a sector page). Where a contribution was
         started is still recorded. Needs the app with migration 036, which
         adds the website's other sectors (Healthcare, Automotive & Mobility, Manufacturing & Industrial) to the form's list.
  1.9.0  "+ Contribute to this sector" on EVERY sector heading, in Robots by Sector AND the RoboValley Directory: each sector page's
         title and each sector's heading on the pages that list sectors (current and future sectors), as one heading row (heading
         and grey description left, the outlined button right, vertically centred; full width below on phones). Directory pages
         send source=directory. The sector bar's "+ Suggest a field" goes through the app like every contribute button. Every
         button goes to the app's /contribute, which now sends administrators to Admin > Moderation (that sector and field, or every
         sector) and moderators to Moderation (their sectors). Administrators and moderators never see the member's Contribute
         form: the page heading and the form stay hidden until the form knows who is signed in, and a reviewer is sent on to
         Moderation (the whole page, also when the form is embedded); after 3 seconds a short note with "Go to Moderation" is the
         fallback. The built-in Contribute form is 0.1.17. Removed: the plugin field reporting (plugin-fields.php, the settings
         section, the signed sync) together with the app's admin Plugins page; rv_contribution_register_fields() stays as a no-op.
         The stored settings stay version 2 (nothing is added or removed). Purge the site cache after updating.
  1.8.0  Every "contribute" button goes through the app: the sector header button, the field buttons, the current form's own
         "Contribute to this sector" button and the sector bar's "+ Contribution" button (rv-contribute-button must-use plugin,
         through its rv_contribute_button_url filter; that file is unchanged) link to the app's /contribute address with the form
         they open and their sector and field. The app decides on the server: administrators go to Admin > Sector Forms (that
         sector and field), moderators to Moderation (that sector), members to the same form as before, and signed-out visitors
         sign in first. The form's "reviewers do not send contributions" message stays as the fallback for someone who opens the
         form page directly. The public Community Ideas page shows its plain empty state when the app answers that the ideas are
         not set up yet, instead of an error. Nothing to configure: the app address is the one the form already uses.
  1.7.0  ONE PLUGIN: the current Contribute form (formerly the separate plugin "RoboValley Contribution (v2)", its 0.1.16 code) is
         built in: folder rv-contribution-v2/, made from that plugin's files by scripts/build-contribution-workflow.mjs (the plugin
         header left out, the version is this plugin's). Upgrading from the two plugins: upload this one; the separate one is switched
         off on the next admin page (never both at once, so no duplicate functions), with a notice. Its improvements come along: a
         sector list that cannot be loaded says why, and a link to a sector that is not open says so. Includes 1.6.1. No database
         change; the stored settings stay version 2.
  1.6.1  (Built for review only, never released.) Share Your Idea: a link that names a sector which is not open any more (archived or switched off in Admin > Sectors) or was
         never a sector says so under the Sector question ("...is not open for contributions right now, so it is not chosen"),
         instead of an unexplained "Not sure". Nothing else changed; the stored settings stay version 2 (no upgrade step).
  1.6.0  Fields added by other plugins: a registration function and filter; the list was sent to the RoboValley app (signed with a
         shared secret) whenever it changed, for the portal's plugins page, which hid a deactivated plugin's fields and archived a
         deleted one's (removed again in 1.9.0). Settings: the registered plugins, the last sync, "Sync now". The stored settings are versioned (rvd_db_version) and upgraded
         on activation and on plugins_loaded. Community Ideas: the sectors as cards (the portal's sector grid) to filter the ideas.
         Needs app migrations 030 and 031 for the plugin fields; everything else works as in 1.5.0.
  1.5.0  "+ Contribute to this sector" in the header of every Robots by Sector page and a sticky button on every field (existing ones,
         ones added later through "Suggest a field" or by other plugins), one injection point (sector-buttons.php), a per-field off
         switch; long words wrap and wide tables scroll inside the cards; the switch-over redirect keeps the field and the way back.
         The Earn (18+) path is not offered to contributors under 18 (the app refuses it too). The shared rules and screens now
         know the owner's decisions on the spec's open points: Unpublish, edit after publishing, Reopen after Rejected (those
         screens are in the app's admin portal; this plugin only shows the form and the public page).
  1.4.0  Hardening: accessibility pass (labelled fields, announced errors, keyboard pills), spam protection on the app side (the same
         idea twice within minutes, a daily cap per member, rate limits), notifications sent by the app, this README.
  1.3.1  The switch-over setting (OFF by default).
  1.3.0  The public "Community Ideas" page ([rv_community_ideas]), created private.
  1.0.0  The "Share Your Idea" form ([rv_contribution_form]) on a private page.
  (1.1.0 and 1.2.0 were not released: the Moderator Workspace and the Admin Approval Dashboard are in the app, not in WordPress.)
