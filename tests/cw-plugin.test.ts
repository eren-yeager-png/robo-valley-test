// The robovalley-contribution WordPress plugin (static checks; it is also run on a throw-away WordPress with the real Astra theme, see
// the pull request). A thin shell: its pages are created private, its files load only on its pages with its version, its pages are
// never cached, it has no WordPress tables or roles, uninstall keeps everything. And the CURRENT form (rv-contribution-v2) is untouched.
import { createHash } from "node:crypto";
import { existsSync, readdirSync, readFileSync } from "node:fs";
import { JSDOM } from "jsdom";
import { describe, expect, it } from "vitest";

const DIR = "frontend/wordpress/plugins/robovalley-contribution/";
const read = (f: string) => readFileSync(f, "utf8").replace(/\r\n/g, "\n");
const PHP = read(DIR + "robovalley-contribution.php");
const strip = (s: string) => s.replace(/\/\*[\s\S]*?\*\//g, "").replace(/^\s*\/\/.*$/gm, "");
const code = strip(PHP);
const SB = read(DIR + "sector-buttons.php"), sb = strip(SB); // the sector pages' buttons: THE injection hook

describe("identity and version", () => {
  it("folder robovalley-contribution, main file, text domain; header version = RV_CONTRIB_VERSION", () => {
    const header = PHP.match(/\* Version: (\d+\.\d+\.\d+)/)![1], constant = PHP.match(/const RV_CONTRIB_VERSION = '([^']+)'/)![1];
    expect(header).toBe(constant);
    expect(PHP).toContain("Text Domain: robovalley-contribution");
  });
  it("every file it loads carries the plugin version (a cache purge serves the new files)", () => {
    for (const m of (code + sb).matchAll(/wp_enqueue_(style|script)\(([^;]+)\);/g)) expect(m[2]).toContain("RV_CONTRIB_VERSION");
  });
});

describe("zero manual setup, never touching what exists", () => {
  it("owns two pages, Share Your Idea and Community Ideas, each with its shortcode", () => {
    expect(code).toContain("'rv_contrib_page_form'  => array( 'share-your-idea', 'Share Your Idea', '[rv_contribution_form]' )");
    expect(code).toContain("'rv_contrib_page_ideas' => array( 'community-ideas', 'Community Ideas', '[rv_community_ideas]' )");
    expect(code).toMatch(/add_shortcode\(\s*'rv_community_ideas'/);
  });
  it("creates its pages as PRIVATE (public only once switched over), only when missing, never duplicating or overwriting one", () => {
    expect(code).toContain("'post_status'  => rv_contrib_switched() ? 'publish' : 'private'");
    expect(code).toContain("get_page_by_path( $slug, OBJECT, 'page' )");
    expect(code).toContain("if ( $existing && has_shortcode( $existing->post_content, trim( $shortcode, '[]' ) ) )"); // someone else's page is never adopted
    expect(code).toMatch(/if \( \$id && get_post\( \$id \) \) \{\s*continue;/);
    expect(code).not.toMatch(/wp_delete_post|wp_trash_post/);
    // the ONLY change it ever makes to a page: the visibility of its own pages, for the switch-over
    expect(code.match(/wp_update_post\(/g)).toHaveLength(1);
    expect(code).toContain("wp_update_post( array( 'ID' => $id, 'post_status' => $want ) )");
    expect(code).toContain("|| ! has_shortcode( $post->post_content, trim( $page[2], '[]' ) )");
    expect(code).toContain("register_activation_hook( __FILE__, 'rv_contrib_setup' )");
    expect(code).toContain("get_option( RV_CONTRIB_OPTION ) !== RV_CONTRIB_VERSION");
  });
  it("uses the app address the current form already uses; its settings: the switch-over and the per-field button switch", () => {
    expect(code).toContain("defined( 'RV_CONTRIBUTION_APP_URL' )");
    expect(code.match(/register_setting\(/g)).toHaveLength(1);
    expect(code).toMatch(/register_setting\(\s*'rv_contrib',\s*RV_CONTRIB_SWITCH,/);
    expect(sb.match(/register_setting\(/g)).toHaveLength(1);
    expect(sb).toMatch(/register_setting\(\s*'rv_contrib',\s*RV_CONTRIB_FIELDS_OFF,/);
  });
  it("no WordPress tables, no WordPress roles or capabilities, no page builder, no theme files", () => {
    expect(code + sb).not.toMatch(/dbDelta|CREATE TABLE|\$wpdb->query|add_role|add_cap|get_template_part|locate_template/i);
    expect(code).not.toMatch(/elementor/i); // (sector-buttons.php only names Elementor's section classes in a comment)
  });
});

describe("loading and caching", () => {
  it("its stylesheet and script load ONLY on pages that contain its shortcodes", () => {
    const hook = code.slice(code.indexOf("'wp_enqueue_scripts'"), code.indexOf("function rv_contrib_container"));
    expect(hook).toMatch(/if \( ! rv_contrib_on_our_page\(\) \) \{\s*return;/);
    expect(code).toContain("has_shortcode( $post->post_content, 'rv_contribution_form' )");
    expect(code).toContain("has_shortcode( $post->post_content, 'rv_community_ideas' )");
  });
  it("its pages are never cached (WordPress caches and LiteSpeed): DONOTCACHEPAGE and no-cache headers", () => {
    expect(code).toContain("define( 'DONOTCACHEPAGE', true )");
    expect(code).toContain("nocache_headers()");
  });
  it("the container escapes the app address; nothing else is printed into the page", () => {
    expect(code).toContain("esc_attr( $base )");
  });
});

describe("uninstall keeps everything by default", () => {
  it("removes only its own options, and only when RV_CONTRIB_UNINSTALL_DELETE is true; never pages or data", () => {
    const u = read(DIR + "uninstall.php");
    expect(u).toContain("defined( 'RV_CONTRIB_UNINSTALL_DELETE' ) && true === RV_CONTRIB_UNINSTALL_DELETE");
    expect(u).not.toMatch(/wp_delete_post|DROP|TRUNCATE|\$wpdb/);
    expect(u).toContain("'rv_contrib_old_form_retired'"); // 1.7.0: the one-time notice's flag is the plugin's own option too
  });
});

describe("the current Contribute form (rv-contribution-v2) changes only as pinned", () => {
  // the files exactly as they are (plugin 0.1.21, built into robovalley-contribution 1.10.2): any other change to them fails here. 0.1.21
  // = 0.1.20 + the shared text-wrapping rules (assets/rv-text-wrap.css, a byte-identical copy of public/cw/text-wrap.css), loaded first
  // by its PHP: only the PHP, the README and that new file changed. 0.1.20
  // = 0.1.18 (built into 1.10.0) + 0.1.19 (built into 1.9.1), plus the header re-raise's review fixes: its script, PHP (the version),
  // README and the generated rv-field-errors.js changed; rv-field-errors.css is 0.1.18's; its stylesheet and markup are 0.1.17's. 0.1.19
  // opens the form from a sector page's link with that sector as a chip in the normal list, and Edit shows the same list for every
  // contribution. 0.1.18 shows every problem in red at its own field with a list at the top (the shared rv-field-errors.js/.css,
  // generated from public/cw). 0.1.17 keeps the page heading and the form hidden until the form knows who is signed in and sends an
  // administrator or a moderator on to Moderation. 0.1.15 and 0.1.16 changed only the script, the version and the README; rv-site.css
  // is 0.1.14's.
  const PINNED: Record<string, string> = {
    "README.txt": "fb45034cd1229345a6dac65ca7ab4ebd31a05c7c05f9d92afcbd5ef4d034f09f",
    "assets/rv-contribution-v2.css": "06f56308c929af648e0b3509b16a8fa7dc4c76c006a255ff7cf4a4eba04cc985",
    "assets/rv-contribution-v2.html": "e2fa559c049e2b73c557ad77d58c2a5e64beb46840d727a7ef4bcba36826b149",
    "assets/rv-contribution-v2.js": "51e924357547530a3a458f4a1fddd559f725ee937b852f7288e11ae38f4f02f9",
    "assets/rv-field-errors.css": "1e1a68f2b9035044393b74f1779f968574a1d40db6252c2e89b35595d4b4d459",
    "assets/rv-field-errors.js": "b8897056632c4298f0eb115d7858a2d69dd2e412ca3229d6f5eec426e0736e48",
    "assets/rv-site.css": "1d7bdbca4ef6dd33922c7e4df90a86e1574ba910da60eff71ce30f4c60b413ec",
    "assets/rv-text-wrap.css": "108bd37acc0ef9d06d7ad9194a641cb699211721ab525780639eb5fd7d16312d",
    "rv-contribution-v2.php": "cea51db67471ac13381a97d1c400bc4b091fe8d6df0d803d0a4402a767898f13",
  };
  it("every file is byte-identical to its pinned 0.1.21 state", () => {
    for (const [f, sha] of Object.entries(PINNED)) {
      const raw = readFileSync("frontend/wordpress/plugins/rv-contribution-v2/" + f);
      expect(createHash("sha256").update(raw).digest("hex"), f).toBe(sha);
    }
  });
  it("1.7.0: the form is BUILT IN, and loaded only while the separate plugin is not active; the plugin's own code never calls it", () => {
    expect(code).toContain("const RV_CONTRIB_OLD_FORM = 'rv-contribution-v2/rv-contribution-v2.php';");
    expect(code).toContain("if ( ! defined( 'RV_C2_VERSION' ) && ! rv_contrib_old_form_active() ) {\n\trequire_once __DIR__ . '/rv-contribution-v2/rv-contribution-v2.php';");
    // active on the site or the whole network, AND its file still there (a plugin whose files were deleted never blocks the built-in copy)
    expect(code).toMatch(/function rv_contrib_old_form_active\(\) \{[\s\S]*?active_sitewide_plugins[\s\S]*?'active_plugins'[\s\S]*?file_exists\( WP_PLUGIN_DIR \. '\/' \. RV_CONTRIB_OLD_FORM \)/);
    const built = read(DIR + "rv-contribution-v2/rv-contribution-v2.php");
    expect(built).toContain("const RV_C2_VERSION = RV_CONTRIB_VERSION;"); // its scripts carry the plugin's version
    expect(built.match(/wp_enqueue_(style|script)\([^;]+\);/g)!.every((e) => e.includes("RV_C2_VERSION"))).toBe(true);
  });
  it("1.7.0: an administrator's admin page switches the separate form plugin off ONCE (not one active for a whole network), and says so once", () => {
    const init = code.match(/'admin_init',\s*function \(\) \{\s*if \( ! rv_contrib_old_form_active\(\) \|\| ! current_user_can\( 'activate_plugins' \) \) \{[\s\S]*?\n\t\}\n\);/)![0];
    expect(init).toMatch(/is_multisite\(\) && array_key_exists\( RV_CONTRIB_OLD_FORM[\s\S]*?return;[\s\S]*?deactivate_plugins\( RV_CONTRIB_OLD_FORM, true \);/);
    expect(init).toContain("update_option( 'rv_contrib_old_form_retired', 'switched-off', false );");
    expect(PHP).toContain("so the separate plugin \"RoboValley Contribution (v2)\" was switched off. The Contribute pages work as before; you can delete that plugin.");
    expect(code).toContain("update_option( 'rv_contrib_old_form_retired', 'told', false );"); // the notice is shown once
    expect(PHP).toContain("Please deactivate the separate plugin \"RoboValley Contribution (v2)\" for the whole network");
  });
  it("1.7.0: while the built-in copy runs, the separate plugin's row offers no Activate (the same functions would load twice)", () => {
    expect(code).toMatch(/\$rv_contrib_old_form_links = function \( \$links \) \{\s*if \( defined\( 'RV_C2_VERSION' \) && ! rv_contrib_old_form_active\(\) \) \{\s*unset\( \$links\['activate'\] \);/);
    expect(code).toContain("add_filter( 'plugin_action_links_' . RV_CONTRIB_OLD_FORM, $rv_contrib_old_form_links );");
    expect(code).toContain("add_filter( 'network_admin_plugin_action_links_' . RV_CONTRIB_OLD_FORM, $rv_contrib_old_form_links );");
    expect(PHP).toContain("esc_html__( 'Built into RoboValley Contribution', 'robovalley-contribution' )");
  });
  it("the plugin's own code never calls the current form's functions or edits its pages; it only names their addresses for the switch-over", () => {
    expect(code + sb).not.toMatch(/rv_c2_/);
    expect(sb.split("\n").filter((l) => /contribute-now/.test(l)).map((l) => l.trim())).toEqual(["return home_url( '/' . ( $slugs ? $slugs[0] : 'contribute-now' ) . '/' );"]);
    const named = code.split("\n").filter((l) => /contribute-now|'contribution'|'contributor'/.test(l)).map((l) => l.trim());
    expect(named).toEqual(["$raw = defined( 'RV_CONTRIBUTION_PAGES' ) ? (string) RV_CONTRIBUTION_PAGES : 'contribute-now,contribution,contributor';"]);
  });
});

describe("the switch-over (one setting, OFF by default; turning it off restores today's behaviour)", () => {
  const tail = code.slice(code.indexOf("function rv_contrib_old_slugs"));
  it("is OFF unless an administrator turned it on; the setting is saved only as '1' or '0'", () => {
    expect(code).toContain("return '1' === (string) get_option( RV_CONTRIB_SWITCH, '0' );");
    expect(code).toContain("const RV_CONTRIB_SWITCH  = 'rv_contrib_switch_over';");
    expect(code).toContain("return '1' === (string) $v ? '1' : '0';");
    expect(code).toContain("add_options_page( 'Contribution workflow', 'Contribution workflow', 'manage_options'");
  });
  it("ON: the current form's pages redirect to Share Your Idea with 301, keeping a cleaned ?sector=, never cached; OFF: nothing", () => {
    const hook = tail.slice(tail.indexOf("'template_redirect'"), tail.indexOf("'the_content'"));
    expect(hook).toMatch(/if \( ! rv_contrib_switched\(\) \|\| is_admin\(\) \|\| wp_doing_ajax\(\) \|\| is_preview\(\) \) \{\s*return;/);
    expect(hook).toContain("! is_page( $slugs )");
    expect(hook).toContain("rv_contrib_sector_arg( wp_unslash( (string) $_GET['sector'] ) )");
    expect(hook).toContain("wp_safe_redirect( $to, 301, 'RoboValley Contribution' );");
    expect(hook).toContain("header( 'Cache-Control: no-store, max-age=0', true );");
    expect(hook).toContain("define( 'DONOTCACHEPAGE', true );");
    expect(code).toContain("return sanitize_title( $first[0] );");
    expect(code).toContain("array( 'contact-us', 'contact', 'share-your-idea', 'community-ideas' )"); // never a contact page, never a loop
  });
  it("1.8.0: the current form's own sector button (printed at priority 1000) goes through the app's /contribute with the live flow and its sector, switched over or not", () => {
    const f = tail.slice(tail.indexOf("'the_content'"), tail.indexOf("'admin_init'"));
    expect(f).toMatch(/if \( false === strpos\( \(string\) \$content, 'rv-c2-sector-btn' \) \|\| ! function_exists\( 'rv_contrib_fields_form_url' \) \) \{\s*return \$content;/);
    expect(f).toContain("$form = rv_contrib_fields_form_url();"); // the live flow: "Share Your Idea" once switched over, else the current form
    expect(f).toContain("esc_url( rv_contrib_route_url( $form, '' !== $sector ? array( 'sector' => $sector ) : array() ) )");
    expect(f).toContain("'#(<a class=\"rv-c2-sector-btn\" href=\")([^\"]*)(\")#'");
    expect(f).toMatch(/\},\s*1001\s*\);/);
  });
  it("the pages follow the setting when it is saved; deactivating the plugin makes them private again", () => {
    expect(code).toContain("add_action( 'update_option_' . RV_CONTRIB_SWITCH, 'rv_contrib_apply_visibility_after_save' );");
    expect(code).toContain("add_action( 'add_option_' . RV_CONTRIB_SWITCH, 'rv_contrib_apply_visibility_after_save' );");
    expect(code).toMatch(/register_deactivation_hook\(\s*__FILE__,\s*function \(\) \{\s*rv_contrib_apply_visibility\( false \);/);
  });
});

describe("\"Contribute to this sector\" on every sector page and every field (sector-buttons.php: THE injection hook)", () => {
  it("is loaded by the plugin itself, so it is active whenever the plugin is", () => {
    expect(code).toContain("require_once __DIR__ . '/sector-buttons.php';");
  });
  it("marks the content area at a LATE priority (after other plugins and page builders), on sector pages and the pages that list sectors", () => {
    const f = sb.slice(sb.indexOf("'the_content'"), sb.indexOf("'wp_enqueue_scripts'"));
    expect(f).toContain("$c = rv_contrib_sector_context();");
    expect(f).toMatch(/if \( ! \$c \|\| ! in_the_loop\(\) \|\| ! is_main_query\(\)/);
    expect(f).toContain('<div class="rv-fields-root" data-rv-sector="\' . esc_attr( $c[\'slug\'] ) . \'" data-rv-sector-group="');
    expect(f).toContain('<div class="rv-sector-list-root" data-rv-sector-group="');
    expect(f).toMatch(/\},\s*PHP_INT_MAX - 10\s*\);/);
  });
  it("1.9.0: BOTH sections (Robots by Sector and RoboValley Directory), current and future sectors, sector pages and the pages that list them", () => {
    const fn = sb.slice(sb.indexOf("function rv_contrib_sections()"), sb.indexOf("/** The fields an administrator turned the button off for:"));
    expect(fn).toContain("defined( 'RV_CONTRIBUTION_SECTOR_PARENT' ) ? sanitize_title( (string) RV_CONTRIBUTION_SECTOR_PARENT ) : 'robots-by-sector'");
    expect(fn).toContain("defined( 'RV_CONTRIBUTION_DIRECTORY_PARENT' ) ? sanitize_title( (string) RV_CONTRIBUTION_DIRECTORY_PARENT ) : 'robovalley-directory'");
    // the RV Sector Bar's sectors (pills): the page a pill links to is a sector page, the pill's tab its section
    expect(fn).toContain("$group = (string) get_post_meta( $p->ID, 'rv_pill_group', true );");
    expect(fn).toContain("get_post( (int) get_post_meta( $p->ID, 'rv_linked_page', true ) )");
    expect(fn).toMatch(/if \( 'tab' === \$group \) \{\s*continue;/);
    // a section's page lists its sectors (its child pages and that tab's pills); a child page of a section's page is a sector page
    expect(fn).toMatch(/if \( \$page->post_name === \$sec\['parent'\] \) \{\s*\$group = \$key;\s*\$kind  = 'list';/);
    expect(fn).toMatch(/if \( \$parent instanceof WP_Post && \$parent->post_name === \$sec\['parent'\] \) \{\s*\$group = \$key;\s*\$kind  = 'page';/);
    expect(fn).toContain("'parent'      => (int) $section_page_id,");
    // a Directory page takes the app's slug of the Robots by Sector sector with one of the same names (page title or pill label)
    expect(fn).toMatch(/if \( 'directory' !== \$group \) \{\s*return \$slug;/);
    expect(fn).toContain("if ( array_intersect( $keys, array_map( 'rv_contrib_name_key', $s['names'] ) ) ) {");
    // titles as plain text: "Agriculture &#038; Dairy" (what get_the_title() gives) must read "Agriculture & Dairy"
    expect(sb).toContain("html_entity_decode( wp_strip_all_tags( (string) $title ), ENT_QUOTES, 'UTF-8' )");
    expect(fn).not.toContain("get_the_title(");
    // decided per page on the server: nothing to configure for a new sector; the filters stay open to other plugins
    for (const f of ["apply_filters( 'rv_contrib_sector_slug', $slug )", "apply_filters( 'rv_contrib_sector_group',", "apply_filters( 'rv_contrib_sector_list', $list, $group )"]) expect(fn).toContain(f);
    expect(sb).toContain("apply_filters( 'rv_contrib_field_selectors', array() )");
    expect(sb).toContain("apply_filters( 'rv_contrib_heading_selectors', array() )");
    expect(fn).not.toMatch(/current_user_can|is_user_logged_in|wp_get_current_user/);
  });
  it("tells the script the kind of page, the section, source=directory and (on a list page) every sector; body classes for the theme", () => {
    const cfg = sb.slice(sb.indexOf("function rv_contrib_fields_config()"), sb.indexOf("/* 2. The content area"));
    expect(cfg).toMatch(/'kind'\s+=> \$c \? \$c\['kind'\] : '',/);
    expect(cfg).toMatch(/'source'\s+=> \( \$c && 'directory' === \$c\['group'\] \) \? 'directory' : '',/);
    expect(cfg).toMatch(/'sectors'\s+=> \$sectors,/);
    expect(sb).toContain("$classes[] = 'list' === $c['kind'] ? 'rv-sector-list' : 'rv-sector-page';");
  });
  it("loads its script and stylesheet late, on sector pages and list pages only, with the version; prints them anyway if another plugin dequeued them", () => {
    const e = sb.slice(sb.indexOf("'wp_enqueue_scripts'"), sb.indexOf("'wp_print_footer_scripts'"));
    expect(e).toMatch(/if \( ! rv_contrib_sector_context\(\) \) \{\s*return;/);
    expect(e).toContain("plugins_url( 'assets/js/rv-sector.js', __FILE__ ), array(), RV_CONTRIB_VERSION, true");
    expect(e).toMatch(/\},\s*PHP_INT_MAX - 10\s*\);/);
    const fb = sb.slice(sb.indexOf("'wp_print_footer_scripts'"), sb.indexOf("'admin_init'"));
    expect(fb).toContain("wp_script_is( 'rv-sector', 'done' )");
    expect(fb).toMatch(/\},\s*PHP_INT_MAX\s*\);/);
  });
  it("shows to every visitor and role: no role, sign-in or switch check hides it; only the per-field setting does", () => {
    expect(sb).not.toMatch(/current_user_can|is_user_logged_in|RV_CONTRIBUTE_PUBLIC|is_admin\(\)/);
    expect(sb).toMatch(/'off'\s+=> rv_contrib_fields_off\(\),/);
    expect(sb).toContain("$parts = array_map( 'sanitize_title', explode( '/', trim( (string) $line ), 2 ) );"); // cleaned, at most "<sector>/<field>"
    expect(read(DIR + "uninstall.php")).toContain("'rv_contrib_fields_off'");
  });
  it("leads to the contribute flow that is live: Share Your Idea once switched over, otherwise the current form's page", () => {
    expect(sb).toMatch(/\$new = rv_contrib_switched\(\) \? rv_contrib_form_url\(\) : '';/);
  });
  it("1.8.0: the buttons go through the app's /contribute (routes by role on the server), carrying that live flow as ?form=", () => {
    expect(sb).toMatch(/'form'\s+=> esc_url_raw\( rv_contrib_route_url\( rv_contrib_fields_form_url\(\) \) \),/);
  });
  it("the switch-over redirect keeps a cleaned field, resource and way back (a page cached before the switch-over)", () => {
    const hook = code.slice(code.indexOf("'template_redirect'", code.indexOf("function rv_contrib_old_slugs")), code.indexOf("'the_content'", code.indexOf("function rv_contrib_old_slugs")));
    expect(hook).toContain("sanitize_title( wp_unslash( (string) $_GET['field'] ) )");
    expect(hook).toContain("esc_url_raw( wp_unslash( (string) $_GET[ $arg ] ), array( 'http', 'https' ) )");
    expect(hook).toContain("foreach ( array( 'resource_url', 'return_to' ) as $arg )");
  });
});

// Plugin 1.9.0: the plugin field reporting of 1.6.0-1.8.0 (plugin-fields.php: other plugins' fields and states sent, signed, to the app's
// admin Plugins page) is gone with that module. The plugin itself stays: the embed, the contribute buttons and the redirects.
describe("1.9.0: no plugin field reporting (the app's admin Plugins module was removed)", () => {
  const phpFiles = (readdirSync(DIR, { recursive: true }) as string[]).filter((f) => f.endsWith(".php")).map((f) => DIR + f.replace(/\\/g, "/"));
  it("plugin-fields.php is gone and nothing loads it; nothing posts to the app's sync address or reads the sync secret", () => {
    expect(existsSync(DIR + "plugin-fields.php")).toBe(false);
    expect(phpFiles.length).toBeGreaterThan(3);
    for (const f of phpFiles) expect(strip(read(f)), f).not.toMatch(/plugin-fields\.php|api\/plugins\/sync|RV_CONTRIBUTION_SYNC_SECRET|RV_CONTRIBUTION_SYNC_URL|rv_contrib_sync_now|X-RV-Signature|rv_contribution_register_plugins|rv_contribution_plugin_fields/);
    expect(code).not.toContain("rv_contrib_plugin_fields_settings_html"); // the settings page has no plugin section
  });
  it("rv_contribution_register_fields() stays, doing nothing, so a plugin that still calls it keeps working (no fatal error)", () => {
    expect(code).toContain("if ( ! function_exists( 'rv_contribution_register_fields' ) ) {");
    const fn = code.slice(code.indexOf("function rv_contribution_register_fields("));
    expect(fn.slice(0, fn.indexOf("}") + 1)).toMatch(/^function rv_contribution_register_fields\( \$plugin_key = '', \$args = array\(\) \) \{[^\n]*\n\s*return false;\s*\}$/);
  });
});

describe("the versioned settings (rvd_db_version, 1.6.0)", () => {
  it("the upgrade routine runs on activation (inside rv_contrib_setup) and on plugins_loaded when the stored version is older", () => {
    expect(code).toContain("const RV_CONTRIB_DB_OPTION  = 'rvd_db_version';");
    expect(code).toMatch(/function rv_contrib_setup\(\) \{[\s\S]*rv_contrib_upgrade\(\);[\s\S]*\}\s*register_activation_hook\( __FILE__, 'rv_contrib_setup' \);/);
    expect(code).toContain("if ( (int) get_option( RV_CONTRIB_DB_OPTION, '1' ) < (int) RV_CONTRIB_DB_VERSION ) {");
  });
  it("it never removes or overwrites a setting (1.9.0 adds nothing: the plugin field reporting's options are no longer made); uninstall removes them only on request", () => {
    const up = code.slice(code.indexOf("function rv_contrib_upgrade()"), code.indexOf("/** The pages this plugin owns"));
    expect(up).not.toMatch(/add_option\( 'rv_contrib_plugin/);
    expect(up).not.toMatch(/delete_option|update_option\( 'rv_contrib_(?!.*DB)/);
    const u = read(DIR + "uninstall.php");
    for (const o of ["rvd_db_version", "rv_contrib_plugin_sync", "rv_contrib_plugin_files", "rv_contrib_uninstalled"]) expect(u).toContain(`'${o}'`);
  });
});

describe("1.8.0: every contribute button goes through the app, which routes by role (administrators, moderators, members, signed out)", () => {
  const fn = code.slice(code.indexOf("function rv_contrib_route_url("), code.indexOf("function rv_contrib_switched("));
  it("rv_contrib_route_url: the app's /contribute with the form (encoded) and the context (encoded); without the app address, the form itself", () => {
    expect(fn).toContain("$app  = rv_contrib_app_url();");
    expect(fn).toMatch(/if \( '' === \$app \) \{\s*return add_query_arg\( \$args, \(string\) \$form \);/);
    expect(fn).toContain("add_query_arg( array_merge( array( 'form' => rawurlencode( (string) $form ) ), $args ), $app . '/contribute' )");
    expect(fn).toContain("array_map( 'rawurlencode', array_filter( array_map( 'strval', (array) $args ), 'strlen' ) )");
  });
  it("the sector bar's \"+ Contribution\" button (rv-contribute-button must-use plugin, unchanged) goes through it with its filter: 1.9.1 WITHOUT the page's sector (the form opens with nothing chosen), still source=directory on a Directory page", () => {
    const f = code.slice(code.indexOf("'rv_contribute_button_url'"), code.indexOf("'do_shortcode_tag'"));
    expect(f).not.toContain("$args['sector']");
    expect(f).toMatch(/if \( \$c && 'directory' === \$c\['group'\] \) \{\s*\$args\['source'\] = 'directory';/);
    expect(f).toContain("return rv_contrib_route_url( (string) $url, $args );");
    expect(read("wp-content-mu-plugins/rv-contribute-button.php")).toContain("apply_filters( 'rv_contribute_button_url', $url )"); // the hook it relies on
  });
  it("1.9.0: the sector bar's \"+ Suggest a field\" (each tab's) goes through it too: kind=Suggestion, the page's sector, source=directory in the Directory tab", () => {
    const f = code.slice(code.indexOf("'do_shortcode_tag'"), code.indexOf("/** The ONE switch-over setting."));
    expect(f).toMatch(/if \( 'rv_sector_bar' !== \$tag \|\| '' === rv_contrib_app_url\(\)/); // without the app address the bar keeps its own behaviour
    expect(f).toContain("'kind'      => 'Suggestion',");
    expect(f).toContain("'source'    => 'directory' === $m[2] ? 'directory' : '',");
    expect(f).toContain("esc_url( rv_contrib_route_url( rv_contrib_fields_form_url(), $args ) )");
    // the visitor's sign-in link and the member's button become the link; "+ Add new field" (WordPress administrators) is left alone
    expect(f).toContain('<a class="rv-pill rv-suggest" href="[^"]*">\\+ Suggest a field</a>|<button type="button" class="rv-pill rv-suggest"[^>]*>\\+ Suggest a field</button>');
    expect(f).not.toContain("rv-add");
    expect(f).toMatch(/\},\s*30,\s*2\s*\);/); // after the must-use plugin's "+ Contribution" (20)
  });
  it("1.9.0: the rewrite's two patterns match the RV Sector Bar's real markup (views.php 2.0.0): each tab's visitor link and member button", () => {
    const f = code.slice(code.indexOf("'do_shortcode_tag'"), code.indexOf("/** The ONE switch-over setting."));
    const outer = f.match(/'#(\(<div class="rv-group"[^']+)#s'/)![1];
    const inner = f.match(/preg_replace\( '#([^']+)#'/)![1];
    const bar = '<nav class="rv-sector-bar" id="rv-sector-bar" aria-label="Robots in Every Field / RoboValley Directory"><div class="rv-fixed" role="tablist"><button type="button" class="rv-tab is-active" role="tab" aria-selected="true" data-group="robots">Robots in Every Field</button></div>'
      + '<div class="rv-group" role="tabpanel" data-group="robots"><a class="rv-pill is-active" href="https://site.example/robots-by-sector/agriculture-dairy/" title="" aria-current="page"><img class="rv-icon" src="https://site.example/i.png" alt="" width="18" height="18"><span>Agriculture &#038; Dairy</span></a><a class="rv-pill rv-suggest" href="https://site.example/wp-login.php?redirect_to=https%3A%2F%2Fsite.example%2F">+ Suggest a field</a></div>'
      + '<div class="rv-group" role="tabpanel" data-group="directory" hidden><button type="button" class="rv-pill rv-suggest" data-group="directory" data-label="RoboValley Directory">+ Suggest a field</button></div>'
      + '<div class="rv-group" role="tabpanel" data-group="extra" hidden><a class="rv-pill rv-add" href="https://site.example/wp-admin/post-new.php?post_type=rv_sector&#038;rv_group=extra">+ Add new field</a></div></nav>';
    const groups = [...bar.matchAll(new RegExp(outer, "gs"))].map((m) => [m[2], new RegExp(inner).test(m[3])]);
    expect(groups).toEqual([["robots", true], ["directory", true], ["extra", false]]); // "+ Add new field" (WordPress administrators) is never touched
  });
  it("1.9.0: no control characters in the plugin's PHP (a pattern with a stray backspace once matched nothing)", () => {
    const files = (readdirSync(DIR, { recursive: true }) as string[]).filter((x) => x.endsWith(".php")).map((x) => DIR + x.replace(/\\/g, "/"));
    for (const f of files) expect(/[\x00-\x08\x0B\x0C\x0E-\x1F]/.test(read(f)), f).toBe(false);
  });
  it("1.9.0: the switch-over redirect keeps the kind (exact values) and source=directory", () => {
    const hook = code.slice(code.indexOf("'template_redirect'", code.indexOf("function rv_contrib_old_slugs")), code.indexOf("'the_content'", code.indexOf("function rv_contrib_old_slugs")));
    expect(hook).toContain("in_array( $kind, array( 'New idea', 'Modification', 'Suggestion', 'Enhancement of existing feature' ), true )");
    expect(hook).toContain("$to = add_query_arg( 'source', 'directory', $to );");
  });
  it("no role is decided on the website: the plugin never reads the visitor's app role for these buttons (the app does, on the server)", () => {
    expect(fn).not.toMatch(/current_user_can|is_user_logged_in|wp_get_current_user/);
  });
});

describe("1.10.0 to 1.10.4: the header account menu on every page of the website (Part A of the header brief)", () => {
  it("the version is 1.10.4 in the header, the constant and the README (1.10.3 plus a 48px tall Sign In tap area at 421-544px)", () => {
    expect(PHP).toMatch(/^ \* Version: 1\.10\.4$/m);
    expect(code).toContain("const RV_CONTRIB_VERSION = '1.10.4';");
    expect(read(DIR + "README.txt")).toMatch(/^RoboValley Contribution - WordPress plugin, version 1\.10\.4\n[\s\S]*\n {2}1\.10\.4 Phones 421-544px wide: [\s\S]*\n {2}1\.10\.3 The header Sign In can never go missing\./);
  });
  it("loads the app's shared rv-header-menu.js on every front-end page: from the app address, with the plugin's version, deferred, in the footer", () => {
    // 1.10.3: only with a usable app address (set, and not this website's own); see the 1.10.3 tests below
    expect(code).toMatch(/function rv_contrib_header_menu_on\(\) \{\s*return '' === rv_contrib_app_url_problem\(\) && ! is_admin\(\) && ! \( function_exists\( 'is_customize_preview' \) && is_customize_preview\(\) \);/);
    expect(code).toContain("wp_enqueue_script( 'rv-header-menu', $app . '/rv-header-menu.js', array(), RV_CONTRIB_VERSION, array( 'in_footer' => true, 'strategy' => 'defer' ) );");
    // its own address for the script, should an optimiser rewrite the tag
    expect(code).toContain("wp_add_inline_script( 'rv-header-menu', 'window.RVHeaderMenuApp = ' . wp_json_encode( $app ) . ';', 'before' );");
  });
  it("marks its tags so LiteSpeed (and Cloudflare) neither delay nor combine them; no other script is touched", () => {
    expect(code).toMatch(/if \( 'rv-header-menu' !== \$handle \) \{\s*return \$tag;\s*\}/);
    expect(code).toContain(`'<script data-no-optimize="1" data-no-defer="1" data-cfasync="false"'`);
  });
  it("hides the theme's old account widget from the first paint (the script then takes it out); nothing without the app address", () => {
    // 1.10.3: the same style also carries the fallback Sign In's look
    expect(code).toContain(String.raw`echo '<style id="rv-header-menu-early">.rv-account-corner{display:none!important}' . RV_CONTRIB_SIGNIN_FALLBACK_CSS . '</style>' . "\n";`);
    expect(code).toMatch(/'wp_head',\s*function \(\) \{\s*if \( rv_contrib_header_menu_on\(\) \) \{/);
  });
  it("the menu script itself draws the Sign In button and the avatar (public/rv-header-menu.js 1.2.0), never the plugin's PHP", () => {
    const menu = read("public/rv-header-menu.js");
    expect(menu).toContain('var VERSION = "1.2.0";');
    expect(menu).toContain('el("a", "rv-signin-btn", "Sign In")');
    // the PHP never draws it; since 1.10.3 it only sizes it on small phones, inside the fallback's stylesheet (the one place it is named)
    const css = (/const RV_CONTRIB_SIGNIN_FALLBACK_CSS = ([\s\S]*?);\n/.exec(code) ?? [])[0] ?? "";
    expect(css).toContain("a.rv-signin-btn");
    expect(code.replace(css, "")).not.toMatch(/rv-signin-btn|rv-hm-/);
  });
});

describe("1.10.3: the header Sign In can never go missing (owner, 03-12-2026)", () => {
  const JS = (/const RV_CONTRIB_SIGNIN_FALLBACK_JS = <<<'JS'\n([\s\S]*?)\nJS;/.exec(PHP) ?? [])[1] ?? "";
  const CSS = ((/const RV_CONTRIB_SIGNIN_FALLBACK_CSS = ([\s\S]*?);\n/.exec(code) ?? [])[1] ?? "").replace(/'\s*\.\s*'/g, "").replace(/^'|'$/g, "");
  // Astra's header as the website has it: the old account widget inside "HTML 1", the Contact Us button, the phone header's menu button
  const HEADER = `<header id="masthead" class="site-header">
    <div class="ast-builder-grid-row"><div class="site-header-section">
      <div class="site-header-focus-item ast-header-html-1"><div class="rv-account-corner"><a class="rv-account-link rv-login" href="/old-login">Sign In</a></div></div>
      <div class="ast-header-button-1"><a class="ast-custom-button-link" href="/contact-us/"><div class="ast-custom-button">Contact Us</div></a></div>
    </div></div>
    <div id="ast-mobile-header"><div class="ast-builder-grid-row"><div class="site-header-section">
      <div class="ast-builder-layout-element" data-section="section-header-mobile-trigger"><button class="menu-toggle">Menu</button></div>
    </div></div></div>
  </header><main>page</main>`;
  const page = (app = "https://app.example.test", url = "https://site.example.test/automotive-mobility/?sector=automotive-mobility&utm_source=x") => {
    const dom = new JSDOM(`<!doctype html><html><head></head><body>${HEADER}</body></html>`, { url, runScripts: "outside-only" });
    const win = dom.window; // jsdom's own window type (Event, document, dispatchEvent)
    const w = win as unknown as { eval: (s: string) => unknown; RVHeaderMenuApp?: string; setTimeout: unknown }; // what the fallback reads
    const timers: Array<() => void> = [];
    w.setTimeout = (f: () => void) => { timers.push(f); return timers.length; };
    w.RVHeaderMenuApp = app;
    w.eval(JS);
    const d = win.document;
    const script = d.createElement("script"); script.id = "rv-header-menu-js"; d.body.appendChild(script); // the app's script tag
    return {
      d,
      fail: () => script.dispatchEvent(new win.Event("error")), // it could not be loaded (404, network, blocked)
      loaded: () => { win.dispatchEvent(new win.Event("load")); timers.splice(0).forEach((f) => f()); }, // the page loaded; 2 s later
      links: () => [...d.querySelectorAll("a.rv-signin-fallback")] as HTMLAnchorElement[],
    };
  };
  const back = (u: string) => "https://app.example.test/login?returnTo=" + encodeURIComponent(u);

  it("is printed just before the app's header script (and marked like it, so optimisers leave it alone)", () => {
    expect(JS.length).toBeGreaterThan(500);
    expect(code).toContain("wp_add_inline_script( 'rv-header-menu', RV_CONTRIB_SIGNIN_FALLBACK_JS, 'before' );");
  });
  it("the header script does not load: a plain Sign In takes the menu's place, after the HTML 1 item and before the phone menu button", () => {
    const p = page(); p.fail();
    const [desk, phone] = p.links();
    expect(p.links()).toHaveLength(2);
    expect(desk.previousElementSibling?.classList.contains("ast-header-html-1")).toBe(true);
    expect(phone.nextElementSibling?.getAttribute("data-section")).toBe("section-header-mobile-trigger");
    expect(phone.classList.contains("rv-signin-fallback--phone")).toBe(true);
    for (const a of p.links()) {
      expect(a.textContent).toBe("Sign In");
      expect(a.href).toBe(back("https://site.example.test/automotive-mobility/?sector=automotive-mobility"));
    }
    expect(p.d.documentElement.getAttribute("data-rv-signin-fallback")).toBe("shown");
  });
  it("the script loads but draws no menu: the same, two seconds after the page loaded; and never twice", () => {
    const p = page(); p.loaded();
    expect(p.links()).toHaveLength(2);
    p.fail(); p.loaded();
    expect(p.links()).toHaveLength(2);
  });
  it("the menu is there: nothing is added (the menu's own Sign In or avatar stays the only one)", () => {
    const p = page();
    p.d.querySelector(".site-header-section")!.insertAdjacentHTML("beforeend", '<div class="rv-header-menu rv-header-menu--site"></div>');
    p.loaded(); p.fail();
    expect(p.links()).toHaveLength(0);
  });
  it("the way back keeps only ?sector= (and &robot= with one sector), like the menu's own Sign In; nothing at all without an app address", () => {
    const p = page("https://app.example.test", "https://site.example.test/contribute-now/?sector=agriculture-dairy&robot=milking-robots&x=1"); p.fail();
    expect(p.links()[0].href).toBe(back("https://site.example.test/contribute-now/?sector=agriculture-dairy&robot=milking-robots"));
    const q = page("https://app.example.test", "https://site.example.test/robots-by-sector/?sector=Not%20Valid"); q.fail();
    expect(q.links()[0].href).toBe(back("https://site.example.test/robots-by-sector/"));
    const none = page(""); none.fail(); none.loaded();
    expect(none.links()).toHaveLength(0);
  });
  it("looks like the menu's own Sign In (the theme's Contact Us button, transparent, colours as CSS variables), sized down at Astra's 921px and 544px steps", () => {
    for (const rule of ["padding:12px 24px", "border:2px solid var(--rv-signin-border,var(--ast-global-color-0,#377a00))", "border-radius:5px", "background:var(--rv-signin-bg,transparent)",
      "color:var(--rv-signin-color,var(--ast-global-color-0,#377a00))", 'font-family:"Rubik",sans-serif', "font-size:16px", "font-weight:500", "line-height:1.3", "text-transform:capitalize", "white-space:nowrap",
      "color:var(--rv-signin-hover-color,#fff);background:var(--rv-signin-hover-bg,var(--ast-global-color-1,#2f6a00))"]) expect(CSS).toContain(rule);
    expect(CSS).toContain("@media (max-width:921px){#masthead a.rv-signin-fallback,a.rv-signin-fallback.rv-signin-fallback{padding:10px 24px;font-size:14px}}");
    expect(CSS).toContain("@media (max-width:544px){#masthead a.rv-signin-fallback,a.rv-signin-fallback.rv-signin-fallback{padding:10px 22px;font-size:14px}}");
    expect(CSS).not.toMatch(/background:#fff/); // no white fill (white is only the hover text and the focus ring's inner edge)
    // the same numbers as the menu's button (public/rv-header-menu.css)
    expect(read("public/rv-header-menu.css").replace(/\r\n/g, "\n")).toMatch(/padding: 12px 24px;\n {2}border: 2px solid var\(--rv-signin-border, var\(--ast-global-color-0, #377a00\)\);\n {2}border-radius: 5px;\n {2}background: var\(--rv-signin-bg, transparent\);/);
    // its selectors: the fallback's own class, or the menu's own phone Sign In; never the logo, the row, the menu button or Contact Us
    const selectors = [...CSS.matchAll(/(?:^|[{}])([^{}@]+)\{/g)].flatMap((m) => m[1].split(","));
    expect(selectors.length).toBeGreaterThan(8);
    expect(selectors.filter((s) => !/a\.rv-signin-fallback/.test(s) && !s.startsWith("#masthead .rv-header-menu.rv-header-menu--phone"))).toEqual([]);
    expect(CSS).not.toMatch(/site-branding|custom-logo|ast-builder-grid-row|menu-toggle|ast-custom-button/);
  });
  it("small phones (420px and below): the phone Sign In (the fallback's and, on the website, the menu's own) takes no width in the header row: a 70px 'Sign In' from 360px, a 32px icon below; the same numbers as public/rv-header-menu.css", () => {
    const PH = "#masthead a.rv-signin-fallback--phone,a.rv-signin-fallback--phone.rv-signin-fallback", MENU = "#masthead .rv-header-menu.rv-header-menu--phone";
    const PHA = "#masthead a.rv-signin-fallback--phone::after,a.rv-signin-fallback--phone.rv-signin-fallback::after";
    expect(CSS).toContain(`@media (max-width:420px){${MENU}:has(>a.rv-signin-btn){margin:0 -6px 0 -64px;padding:0}${MENU} a.rv-signin-btn,${PH}{position:relative;width:70px;height:40px;padding:0 6px;font-size:13px}${MENU} a.rv-signin-btn::after,${PHA}{content:"";position:absolute;top:-6px;right:-6px;bottom:-6px;left:-4px}${PH}{margin:0 -6px 0 -64px}}`);
    expect(CSS).toContain(`@media (max-width:359px){${MENU}:has(>a.rv-signin-btn),${PH}{margin:0 -6px 0 -26px}${MENU} a.rv-signin-btn,${PH}{width:32px;height:32px;padding:0;font-size:0}`);
    expect(CSS).toMatch(/::before\{content:"";width:18px;height:18px;background:currentColor;-webkit-mask:url\("data:image\/svg\+xml,[^"']+"\) center\/contain no-repeat;mask:/);
    const menu = read("public/rv-header-menu.css");
    for (const v of ["margin: 0 -6px 0 -64px;", "width: 70px; height: 40px; padding: 0 6px; font-size: 13px;", "margin: 0 -6px 0 -26px;", "width: 32px; height: 32px; padding: 0; font-size: 0;"]) expect(menu, v).toContain(v);
    // the tap area (an invisible ::after): 76x48 'Sign In', 44x48 icon (also at 320-322px, owner 12-2026); the same insets as the menu's
    expect(CSS).toContain(`${MENU} a.rv-signin-btn::after,${PHA}{top:-10px;right:-6px;bottom:-10px;left:-10px}`);
    expect(CSS).not.toMatch(/@media \(max-width:3(?:[0-4]\d|5[0-8])px\)/);
    expect(CSS.match(/::after\{/g)).toHaveLength(3);
    for (const v of ['content: ""; position: absolute; top: -6px; right: -6px; bottom: -6px; left: -4px;', "top: -10px; right: -6px; bottom: -10px; left: -10px;"]) expect(menu, v).toContain(v);
    expect(menu).not.toContain("::after { left:");
    // 1.10.4 (#119): 421-544px keeps the theme's 92x42 button; the ::after adds 3px above and below (48px tall) with its sides on the
    // button's, so it never reaches the logo or the menu button; the same insets as the menu's own (public/rv-header-menu.css)
    expect(CSS).toContain(`@media (min-width:421px) and (max-width:544px){${MENU} a.rv-signin-btn,${PH}{position:relative}${MENU} a.rv-signin-btn::after,${PHA}{content:"";position:absolute;top:-5px;right:-2px;bottom:-5px;left:-2px}}`);
    expect(menu).toContain("@media (min-width: 421px) and (max-width: 544px) {");
    expect(menu).toContain('a.rv-signin-btn::after { content: ""; position: absolute; top: -5px; right: -2px; bottom: -5px; left: -2px; }');
    // the icon is the same picture in both
    const icon = (t: string) => (/data:image\/svg\+xml,([^"]+)"/.exec(t) ?? [])[1];
    expect(icon(CSS)).toBeTruthy();
    expect(icon(CSS)).toBe(icon(menu));
  });
  it("only with a usable app address: when it is missing or this website's own domain (with or without www.), no header script and no hidden theme control", () => {
    expect(code).toMatch(/function rv_contrib_host\( \$url \) \{\s*\$h = strtolower\( \(string\) wp_parse_url\( \(string\) \$url, PHP_URL_HOST \) \);\s*return 0 === strpos\( \$h, 'www\.' \) \? substr\( \$h, 4 \) : \$h;/);
    expect(code).toMatch(/function rv_contrib_app_url_problem\(\) \{\s*\$app = rv_contrib_app_url\(\);\s*if \( '' === \$app \) \{\s*return 'missing';\s*\}\s*return rv_contrib_host\( \$app \) === rv_contrib_host\( home_url\( '\/' \) \) \? 'website' : '';/);
    // the header script and the early style (which hides the theme's control) both depend on rv_contrib_header_menu_on()
    expect(code).toMatch(/'wp_enqueue_scripts',\s*function \(\) \{\s*if \( ! rv_contrib_header_menu_on\(\) \) \{\s*return;/);
    expect(code).toMatch(/'wp_head',\s*function \(\) \{\s*if \( rv_contrib_header_menu_on\(\) \) \{/);
  });
  it("warns administrators only, in wp-admin, with the value to set and the line for wp-config.php; visitors never see it", () => {
    const at = code.indexOf("$problem = rv_contrib_app_url_problem();");
    const notice = code.slice(code.lastIndexOf("'admin_notices'", at), at + 1800);
    expect(notice).toMatch(/^'admin_notices',\s*function \(\) \{\s*if \( ! current_user_can\( 'manage_options' \) \) \{\s*return;/);
    expect(notice).toContain("It must be the RoboValley app\\'s own address: expected %2$s. Set it in wp-config.php: %3$s then purge the page cache (LiteSpeed: Purge All).");
    expect(notice).toContain(`"define( 'RV_CONTRIBUTION_APP_URL', '" . $expected . "' );"`);
    expect(notice).toContain("echo '<div class=\"notice notice-error\" id=\"rv-contrib-app-url-notice\"><p>' . esc_html( $text ) . '</p></div>';");
    expect(code).toMatch(/function rv_contrib_expected_app_url\(\) \{[\s\S]*?apply_filters\( 'robovalley_api_base', get_option\( 'robovalley_api_base', '' \) \)[\s\S]*?return 'https:\/\/app\.' \. \$site;/);
    expect((code.match(/rv-contrib-app-url-notice/g) ?? []).length).toBe(1); // printed nowhere else, so never on the website's pages
  });
});
