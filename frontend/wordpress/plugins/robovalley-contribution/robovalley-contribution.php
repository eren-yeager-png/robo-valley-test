<?php
/**
 * Plugin Name: RoboValley Contribution
 * Description: The Contribution Publishing Workflow on the website: the "Share Your Idea" form ([rv_contribution_form]) and the public "Community Ideas" page ([rv_community_ideas]). A thin shell: the screens are plain HTML, CSS and JavaScript, and all data lives in the RoboValley app (no WordPress tables, no WordPress roles). The Moderator Workspace and the Admin Approval Dashboard are in the app's admin portal.
 * Version: 1.10.4
 * Requires at least: 6.4
 * Requires PHP: 7.4
 * Author: RoboValley
 * License: GPL-2.0-or-later
 * Text Domain: robovalley-contribution
 *
 * Zero manual setup: on activation (and whenever this file's version changes) it creates its pages if missing, as PRIVATE (visible
 * to WordPress administrators only), and never touches a page someone edited or the pages of the current Contribute form.
 *
 * ONE PLUGIN (1.7.0): the current Contribute form, until 1.6 the separate plugin "RoboValley Contribution (v2)" (rv-contribution-v2),
 * is built in (folder rv-contribution-v2/, see below). Upload this ONE plugin; the separate one is switched off by itself.
 *
 * The app address is the one the current Contribute form already uses: RV_CONTRIBUTION_APP_URL in wp-config.php (or, if that is not
 * set, the robovalley_api_base option of the RoboValley Landing plugin). Nothing new to configure.
 *
 * SWITCH-OVER (one setting, OFF by default: Settings > Contribution workflow). ON: both pages are public, the current form's pages
 * (contribute-now, contribution, contributor, or RV_CONTRIBUTION_PAGES) redirect to "Share Your Idea" with 301 (keeping ?sector=, never
 * cached so it can be undone), and the "Contribute to this sector" button points at the new form. OFF: the pages are private
 * again, no redirect, and the current form serves its pages. Deactivating this plugin switches off everything it does, the built-in
 * Contribute form included (the pages then show their own content); to go back to the two separate plugins, upload their ZIPs.
 *
 * "+ CONTRIBUTE TO THIS SECTOR" NEXT TO THE HEADING of every sector page (sector-buttons.php: THE injection hooks, do not remove
 * them). On as soon as the plugin is active, for every visitor and role, independent of the switch-over: it opens the contribute flow
 * that is live (the current form, or "Share Your Idea" once switched over) with the sector chosen; more sectors can be added. 1.9.1:
 * it is the only one on the page (the fields no longer get a button), and "+ Contribution" opens the form with no sector chosen.
 *
 * EVERY "CONTRIBUTE" BUTTON GOES THROUGH THE APP (1.8.0, routing 1.9.0): the sector header button, the current
 * form's own "Contribute to this sector" button, the "+ Contribution" button of the sector bar (the rv-contribute-button must-use plugin,
 * through its rv_contribute_button_url filter; that file is not changed) and the sector bar's "+ Suggest a field" link to the app's
 * /contribute address with the form they open (?form=) and their sector and field (and source=directory on a RoboValley Directory
 * page). The app reads the visitor's sign-in on the server: administrators land on Admin > Moderation (that sector and field, or every
 * sector when the button has none), moderators on Moderation (that sector, within the sectors they review), members on the same form
 * as before with the sector (and field) filled in, and signed-out visitors sign in first and are then routed the same way. Without the
 * app address the buttons keep pointing at the form.
 *
 * FIELDS ADDED BY OTHER PLUGINS get Contribute buttons like every field (sector-buttons.php, the data-rv-field contract). 1.6.0-1.8.0
 * also reported those plugins and their state to the app's admin Plugins page; that page and the reporting were removed in 1.9.0
 * (rv_contribution_register_fields() stays, doing nothing, so a plugin that still calls it keeps working).
 *
 * UPGRADES: the settings this plugin keeps are versioned (option rvd_db_version). rv_contrib_upgrade() brings them up to date on
 * activation and, when the stored version is older than this file's, on plugins_loaded: nothing to run by hand. The plugin has no
 * WordPress tables (all data lives in the RoboValley app), so there is nothing for dbDelta(); uninstalling never deletes contributions
 * or fields (they are in the app).
 */

if ( ! defined( 'ABSPATH' ) ) {
	exit;
}

const RV_CONTRIB_VERSION = '1.10.4';
const RV_CONTRIB_OPTION  = 'rv_contrib_setup_version';
const RV_CONTRIB_SWITCH  = 'rv_contrib_switch_over';
const RV_CONTRIB_DB_VERSION = '2';            // the version of the settings this plugin keeps (1: up to 1.5.0; 2: from 1.6.0)
const RV_CONTRIB_DB_OPTION  = 'rvd_db_version';

require_once __DIR__ . '/sector-buttons.php'; // the header button and the field buttons of the sector pages: the one injection hook

if ( ! function_exists( 'rv_contribution_register_fields' ) ) {
	/**
	 * Kept so that a plugin which still calls it keeps working. 1.6.0-1.8.0 sent the fields registered here to the app's admin Plugins
	 * page, which was removed in 1.9.0: it does nothing now. A plugin's sections on a sector page get their Contribute buttons from
	 * sector-buttons.php like every other field.
	 *
	 * @param string $plugin_key Unused.
	 * @param array  $args       Unused.
	 * @return bool  Always false (nothing is registered).
	 */
	function rv_contribution_register_fields( $plugin_key = '', $args = array() ) { // phpcs:ignore Generic.CodeAnalysis.UnusedFunctionParameter.Found -- kept for callers
		return false;
	}
}

/*
 * THE CONTRIBUTE FORM, BUILT IN (1.7.0). The former separate plugin "RoboValley Contribution (v2)" ships in this plugin's
 * rv-contribution-v2/ folder, file for file (scripts/build-contribution-workflow.mjs makes the copy; only its plugin header is left out
 * and its version is this plugin's). It reads the same wp-config.php settings as before (RV_CONTRIBUTION_V2, RV_CONTRIBUTION_APP_URL,
 * RV_CONTRIBUTION_PAGES, RV_CONTRIBUTE_PUBLIC, RV_CONTRIBUTION_SECTOR_PARENT) and stores nothing in the database: nothing to migrate.
 * ONE COPY AT A TIME: while the separate plugin is still active (a site that had both), it keeps serving the form and the built-in copy
 * is NOT loaded (both declare the same functions). An administrator's next admin page switches the separate plugin off once, and a
 * notice says so; from then on the built-in copy serves the form, so the site never shows two forms or fails on a duplicate.
 */
const RV_CONTRIB_OLD_FORM = 'rv-contribution-v2/rv-contribution-v2.php';

/** Is the former separate form plugin active (and present) on this site? Read from the settings: it may load after this plugin. */
function rv_contrib_old_form_active() {
	$network = is_multisite() && array_key_exists( RV_CONTRIB_OLD_FORM, (array) get_site_option( 'active_sitewide_plugins', array() ) );
	$active  = $network || in_array( RV_CONTRIB_OLD_FORM, (array) get_option( 'active_plugins', array() ), true );
	return $active && file_exists( WP_PLUGIN_DIR . '/' . RV_CONTRIB_OLD_FORM );
}
if ( ! defined( 'RV_C2_VERSION' ) && ! rv_contrib_old_form_active() ) {
	require_once __DIR__ . '/rv-contribution-v2/rv-contribution-v2.php';
}

/* An administrator's admin page: the separate form plugin is switched off once (silently: it has no deactivation step of its own),
   and the notice below says so. One activated for a whole network (multisite) is left to the network administrator, with a notice. */
add_action(
	'admin_init',
	function () {
		if ( ! rv_contrib_old_form_active() || ! current_user_can( 'activate_plugins' ) ) {
			return;
		}
		if ( is_multisite() && array_key_exists( RV_CONTRIB_OLD_FORM, (array) get_site_option( 'active_sitewide_plugins', array() ) ) ) {
			return;
		}
		deactivate_plugins( RV_CONTRIB_OLD_FORM, true );
		update_option( 'rv_contrib_old_form_retired', 'switched-off', false );
	}
);
/* On the Plugins screen the separate form plugin offers no "Activate" while the built-in copy runs: activating it would load the same
   functions twice (WordPress would refuse it with a fatal-error message and change nothing). Its row says where the form is now. */
$rv_contrib_old_form_links = function ( $links ) {
	if ( defined( 'RV_C2_VERSION' ) && ! rv_contrib_old_form_active() ) {
		unset( $links['activate'] );
		$links['rv-built-in'] = '<span>' . esc_html__( 'Built into RoboValley Contribution', 'robovalley-contribution' ) . '</span>';
	}
	return $links;
};
add_filter( 'plugin_action_links_' . RV_CONTRIB_OLD_FORM, $rv_contrib_old_form_links );
add_filter( 'network_admin_plugin_action_links_' . RV_CONTRIB_OLD_FORM, $rv_contrib_old_form_links );

add_action(
	'admin_notices',
	function () {
		if ( ! current_user_can( 'activate_plugins' ) ) {
			return;
		}
		if ( rv_contrib_old_form_active() ) {
			echo '<div class="notice notice-warning"><p>' . esc_html__( 'RoboValley Contribution now includes the Contribute form. Please deactivate the separate plugin "RoboValley Contribution (v2)" for the whole network: until then it keeps serving the form.', 'robovalley-contribution' ) . '</p></div>';
			return;
		}
		if ( 'switched-off' === (string) get_option( 'rv_contrib_old_form_retired', '' ) ) {
			echo '<div class="notice notice-success is-dismissible"><p>' . esc_html__( 'RoboValley Contribution now includes the Contribute form, so the separate plugin "RoboValley Contribution (v2)" was switched off. The Contribute pages work as before; you can delete that plugin.', 'robovalley-contribution' ) . '</p></div>';
			update_option( 'rv_contrib_old_form_retired', 'told', false );
		}
	}
);

/**
 * Brings this plugin's stored settings up to RV_CONTRIB_DB_VERSION, one step at a time, each step safe to run again. It only ADDS
 * options that are missing (add_option never overwrites), so a site's settings, pages and switches stay exactly as they are.
 * Runs on activation (inside rv_contrib_setup) and on plugins_loaded whenever the stored version is older than this file's.
 */
function rv_contrib_upgrade() {
	$from = (int) get_option( RV_CONTRIB_DB_OPTION, '1' );
	if ( $from < 2 ) {
		// 1.6.0-1.8.0 added the state of the plugin field reporting here (rv_contrib_plugin_sync, rv_contrib_plugin_files,
		// rv_contrib_uninstalled). 1.9.0 removed that reporting, so nothing is added any more; a site that has those options keeps
		// them untouched (this step only ever adds) and uninstall.php deletes them.
	}
	if ( (string) get_option( RV_CONTRIB_DB_OPTION, '' ) !== RV_CONTRIB_DB_VERSION ) {
		update_option( RV_CONTRIB_DB_OPTION, RV_CONTRIB_DB_VERSION, false );
	}
}

/** The pages this plugin owns: option name => [slug, title, shortcode]. */
function rv_contrib_pages() {
	return array(
		'rv_contrib_page_form'  => array( 'share-your-idea', 'Share Your Idea', '[rv_contribution_form]' ),
		'rv_contrib_page_ideas' => array( 'community-ideas', 'Community Ideas', '[rv_community_ideas]' ),
	);
}

/** The app address (http or https, no trailing slash), or '' when it is missing or does not look like one. */
function rv_contrib_app_url() {
	$u = defined( 'RV_CONTRIBUTION_APP_URL' ) ? (string) RV_CONTRIBUTION_APP_URL : (string) get_option( 'robovalley_api_base', '' );
	$u = rtrim( trim( $u ), '/' );
	return preg_match( '#^https?://[A-Za-z0-9.\-]+(:[0-9]{1,5})?(/[A-Za-z0-9._~\-/]*)?$#', $u ) ? $u : '';
}

/** A web address's host in lower case, without a leading "www." ('' if there is none). */
function rv_contrib_host( $url ) {
	$h = strtolower( (string) wp_parse_url( (string) $url, PHP_URL_HOST ) );
	return 0 === strpos( $h, 'www.' ) ? substr( $h, 4 ) : $h;
}

/**
 * 1.10.3: is the app address usable? '' when it is; 'missing' when it is not set; 'website' when it is this website's own address.
 * The app address must be the RoboValley app's own domain: with the website's address there, the header loaded its script from the
 * website (which has no such file, 404), so visitors saw no Sign In at all.
 */
function rv_contrib_app_url_problem() {
	$app = rv_contrib_app_url();
	if ( '' === $app ) {
		return 'missing';
	}
	return rv_contrib_host( $app ) === rv_contrib_host( home_url( '/' ) ) ? 'website' : '';
}

/** 1.10.3: the value the app address should have here, for the administrators' warning: the RoboValley Landing plugin's app address
 *  when that is another domain, else app.<this website's domain>. Never used as the address itself. */
function rv_contrib_expected_app_url() {
	$site = rv_contrib_host( home_url( '/' ) );
	$o    = rtrim( trim( (string) apply_filters( 'robovalley_api_base', get_option( 'robovalley_api_base', '' ) ) ), '/' );
	if ( preg_match( '#^https://[A-Za-z0-9.\-]+(:[0-9]{1,5})?$#', $o ) && rv_contrib_host( $o ) !== $site ) {
		return $o;
	}
	return 'https://app.' . $site;
}

/**
 * A "contribute" button's address (1.8.0): the app's /contribute with the form the button opens (?form=) and the button's context
 * (?sector=, ?field=, ?kind=, ?source=, ...), so the app routes by role on the server (1.9.0): administrators to Admin > Moderation,
 * moderators to Moderation (their sectors), members to $form exactly as before, visitors to sign in first. Without the app address:
 * $form itself, with the same context. Values are encoded here. THE one helper for every contribute button of the website.
 */
function rv_contrib_route_url( $form, $args = array() ) {
	$args = array_map( 'rawurlencode', array_filter( array_map( 'strval', (array) $args ), 'strlen' ) );
	$app  = rv_contrib_app_url();
	if ( '' === $app ) {
		return add_query_arg( $args, (string) $form );
	}
	return add_query_arg( array_merge( array( 'form' => rawurlencode( (string) $form ) ), $args ), $app . '/contribute' );
}

/* The "+ Contribution" button of the sector bar (the rv-contribute-button must-use plugin) goes through the app too (1.8.0): its own
   address stays the form members open, and on a RoboValley Directory page it says source=directory (1.9.0). 1.9.1: it no longer
   carries the page's sector, so the form opens with NO sector chosen; only "Contribute to this sector" (next to a sector's heading)
   opens it with that sector chosen. */
add_filter(
	'rv_contribute_button_url',
	function ( $url ) {
		$c    = function_exists( 'rv_contrib_sector_context' ) ? rv_contrib_sector_context() : null;
		$args = array();
		if ( $c && 'directory' === $c['group'] ) {
			$args['source'] = 'directory';
		}
		return rv_contrib_route_url( (string) $url, $args );
	},
	20
);

/* "+ Suggest a field" in the sector bar goes through the app like every contribute button (1.9.0). The RV Sector Bar prints it once
   in each tab: a sign-in link for visitors, or a button that opens the bar's own suggestion form for members. Both become one link to
   the app's /contribute with kind=Suggestion, the page's sector, source=directory in the RoboValley Directory tab and the page to come
   back to; the app then routes by role (administrators and moderators to Moderation, members to the form as a Suggestion, visitors to
   sign in first). "+ Add new field" (the bar's own editor, for WordPress administrators) is left as it is, and without the app address
   the bar keeps its own behaviour. Priority 30: after the must-use plugin adds "+ Contribution" (20). */
add_filter(
	'do_shortcode_tag',
	function ( $output, $tag ) {
		if ( 'rv_sector_bar' !== $tag || '' === rv_contrib_app_url() || false === strpos( (string) $output, 'rv-suggest' ) ) {
			return $output;
		}
		$c      = function_exists( 'rv_contrib_sector_context' ) ? rv_contrib_sector_context() : null;
		$sector = ( $c && 'page' === $c['kind'] ) ? $c['slug'] : '';
		$back   = home_url( add_query_arg( array() ) );
		return (string) preg_replace_callback(
			'#(<div class="rv-group"[^>]*\sdata-group="([a-z0-9_-]+)"[^>]*>)(.*?)(</div>)#s',
			function ( $m ) use ( $sector, $back ) {
				$args = array(
					'kind'      => 'Suggestion',
					'sector'    => $sector,
					'source'    => 'directory' === $m[2] ? 'directory' : '',
					'return_to' => esc_url_raw( $back ),
				);
				$link = '<a class="rv-pill rv-suggest" href="' . esc_url( rv_contrib_route_url( rv_contrib_fields_form_url(), $args ) ) . '" data-group="' . esc_attr( $m[2] ) . '" data-rv-routed="1">+ Suggest a field</a>';
				$body = preg_replace( '#<a class="rv-pill rv-suggest" href="[^"]*">\+ Suggest a field</a>|<button type="button" class="rv-pill rv-suggest"[^>]*>\+ Suggest a field</button>#', $link, $m[3], 1 );
				return $m[1] . $body . $m[4];
			},
			(string) $output
		);
	},
	30,
	2
);

/** The ONE switch-over setting. Off unless an administrator turned it on. */
function rv_contrib_switched() {
	return '1' === (string) get_option( RV_CONTRIB_SWITCH, '0' );
}

/**
 * Idempotent setup: creates each missing page (private, or public once switched over, with its shortcode). A page that exists is never
 * changed or duplicated (an existing page with the same address is used only if it already holds this plugin's shortcode); a page that
 * was deleted is not re-created on every load (only when the version changes).
 */
function rv_contrib_setup() {
	foreach ( rv_contrib_pages() as $option => $page ) {
		list( $slug, $title, $shortcode ) = $page;
		$id = (int) get_option( $option, 0 );
		if ( $id && get_post( $id ) ) {
			continue;
		}
		$existing = get_page_by_path( $slug, OBJECT, 'page' );
		if ( $existing && has_shortcode( $existing->post_content, trim( $shortcode, '[]' ) ) ) {
			update_option( $option, (int) $existing->ID, false );
			continue;
		}
		$new_id = wp_insert_post(
			array(
				'post_type'    => 'page',
				'post_status'  => rv_contrib_switched() ? 'publish' : 'private',
				'post_title'   => $title,
				'post_name'    => $slug,
				'post_content' => $shortcode,
			),
			true
		);
		if ( ! is_wp_error( $new_id ) ) {
			update_option( $option, (int) $new_id, false );
			update_post_meta( $new_id, 'site-post-title', 'disabled' ); // Astra: the screen has its own heading (other themes ignore this)
		}
	}
	update_option( RV_CONTRIB_OPTION, RV_CONTRIB_VERSION, false );
	rv_contrib_upgrade(); // the stored settings' version (rvd_db_version): on activation too
	rv_contrib_apply_visibility();
}
register_activation_hook( __FILE__, 'rv_contrib_setup' );

/**
 * The switch-over's visibility: this plugin's own pages are public while switched over and private otherwise. Only the post status of
 * a page this plugin owns, that still holds its shortcode and is not in the trash, is ever changed; nothing else on the site.
 */
function rv_contrib_apply_visibility( $public = null ) {
	$public = null === $public ? rv_contrib_switched() : (bool) $public;
	foreach ( rv_contrib_pages() as $option => $page ) {
		$id   = (int) get_option( $option, 0 );
		$post = $id ? get_post( $id ) : null;
		if ( ! $post || 'page' !== $post->post_type || 'trash' === $post->post_status || ! has_shortcode( $post->post_content, trim( $page[2], '[]' ) ) ) {
			continue;
		}
		$want = $public ? 'publish' : 'private';
		if ( $post->post_status !== $want ) {
			wp_update_post( array( 'ID' => $id, 'post_status' => $want ) );
		}
	}
}
/* Deactivating the plugin is a full undo: its pages go back to private (the setting itself is kept for a re-activation). */
register_deactivation_hook(
	__FILE__,
	function () {
		rv_contrib_apply_visibility( false );
	}
);
add_action(
	'plugins_loaded',
	function () {
		if ( get_option( RV_CONTRIB_OPTION ) !== RV_CONTRIB_VERSION ) {
			rv_contrib_setup();
		}
		if ( (int) get_option( RV_CONTRIB_DB_OPTION, '1' ) < (int) RV_CONTRIB_DB_VERSION ) {
			rv_contrib_upgrade(); // an update copied in without activation (FTP, a host's updater): the settings catch up on their own
		}
	}
);

/** Does the current request show one of our shortcodes? */
function rv_contrib_on_our_page() {
	if ( ! is_singular() ) {
		return false;
	}
	$post = get_post();
	return $post && ( has_shortcode( $post->post_content, 'rv_contribution_form' ) || has_shortcode( $post->post_content, 'rv_community_ideas' ) );
}

/* 1.9.0: the "Share Your Idea" page carries rv-contrib-checking until the form knows who is signed in, so the page's own heading is
   hidden with the form: an administrator or moderator is sent on (to the app's /contribute, which opens Moderation) before seeing
   any of it; the form's script removes the class for everyone else. The rule that hides it is printed in that page's head only (the
   plugin's stylesheet never restyles the theme: every rule of it is scoped under .rv-app), and shows the heading after 5 seconds
   anyway if the script never runs. */
function rv_contrib_is_form_page() {
	if ( ! is_singular() ) {
		return false;
	}
	$post = get_post();
	return $post && has_shortcode( $post->post_content, 'rv_contribution_form' );
}
add_filter(
	'body_class',
	function ( $classes ) {
		if ( rv_contrib_is_form_page() ) {
			$classes[] = 'rv-contrib-checking';
		}
		return $classes;
	}
);
add_action(
	'wp_head',
	function () {
		if ( rv_contrib_is_form_page() ) {
			// rv-contrib-leaving: a reviewer is on the way to Moderation, so the 5-second reveal never comes
			echo '<style id="rv-contrib-checking-css">body.rv-contrib-checking .entry-header,body.rv-contrib-checking .entry-title{visibility:hidden;animation:rv-contrib-reveal 0s 5s forwards}@keyframes rv-contrib-reveal{to{visibility:visible}}body.rv-contrib-leaving .entry-header,body.rv-contrib-leaving .entry-title{visibility:hidden!important;animation:none!important}</style>' . "\n";
		}
	}
);

/* Our pages are personal (the form) or live (published ideas): never cached by WordPress caches or LiteSpeed. */
add_action(
	'template_redirect',
	function () {
		if ( rv_contrib_on_our_page() ) {
			if ( ! defined( 'DONOTCACHEPAGE' ) ) {
				define( 'DONOTCACHEPAGE', true );
			}
			nocache_headers();
		}
	}
);

/* Our stylesheet and script, ONLY on pages that contain our shortcodes, with the plugin's version so a cache purge serves new files. */
add_action(
	'wp_enqueue_scripts',
	function () {
		if ( ! rv_contrib_on_our_page() ) {
			return;
		}
		wp_enqueue_style( 'rv-contribution', plugins_url( 'assets/css/contribution-workflow.css', __FILE__ ), array(), RV_CONTRIB_VERSION );
		wp_enqueue_script( 'rv-contribution', plugins_url( 'assets/js/robovalley-contribution.js', __FILE__ ), array(), RV_CONTRIB_VERSION, true );
	}
);

/*
 * 1.10.0: THE HEADER ACCOUNT MENU ON EVERY PAGE OF THE WEBSITE. The app's shared script rv-header-menu.js (the one every portal of the
 * app already shows) draws "Sign In" for visitors, styled exactly like the theme's "Contact Us" button, and for signed-in people the
 * avatar with the first letter of their name and the account menu (My profile, My contributions, Contribute, Sign Out; reviewers and
 * administrators get their own items, administrators the admin dashboard's avatar). It stands in for the theme's old account widget
 * (.rv-account-corner, typed into Astra's "HTML 1" header element: a grey "Sign In", a grey user icon and its own dashboard / profile
 * / logout menu): the script takes that widget out of the page, and the rule printed in the head hides it from the first paint, so the
 * old grey button never flashes. The script comes from the app (RV_CONTRIBUTION_APP_URL), with this plugin's version so a cache purge
 * serves the new file, deferred, and marked so page optimisers (LiteSpeed) neither delay nor combine it. Not in the Customizer's
 * preview (the theme's own header stays editable there), and nothing at all without the app address.
 * 1.10.1: the same on top of 1.9.1 (one "Contribute to this sector" per sector page). The menu (the app's script 1.2.0) also has
 * "My dashboard" for members, never loads Bootstrap on the website (its own dropdown instead), and its Sign In keeps the
 * Contribute form's chosen sector.
 * 1.10.3: the Sign In can never go missing. (1) Only with a usable app address (rv_contrib_app_url_problem()): when it is missing or
 * is this website's own address, the theme's own account control stays as it was and administrators get a warning in wp-admin.
 * (2) A fallback: if the script does not load (404, the app is down, a blocker) or draws no menu, a plain "Sign In" to the app's
 * /login takes the menu's place (RV_CONTRIB_SIGNIN_FALLBACK_JS, styled like "Contact Us" by RV_CONTRIB_SIGNIN_FALLBACK_CSS).
 */
function rv_contrib_header_menu_on() {
	return '' === rv_contrib_app_url_problem() && ! is_admin() && ! ( function_exists( 'is_customize_preview' ) && is_customize_preview() );
}

/**
 * 1.10.3: printed just before the app's header script (and marked like it, so optimisers leave it alone). If that script does not
 * load (its error event) or has drawn no menu two seconds after the page loaded, it puts a plain "Sign In" where the menu goes: after
 * Astra's "HTML 1" item (one per header row) and, in the phone header, before the menu button, exactly like the script would. The
 * link opens the app's /login and comes back to this page, keeping ?sector= (and &robot=) as the menu's own Sign In does.
 */
const RV_CONTRIB_SIGNIN_FALLBACK_JS = <<<'JS'
(function () {
	var app = String(window.RVHeaderMenuApp || "").replace(/\/+$/, ""), done = false;
	if (!/^https?:\/\/[^\/]+/.test(app)) return;
	function page() {
		var p = location.origin + location.pathname, m = /[?&]sector=([a-z0-9,-]{1,700})(?:&|$)/.exec(location.search);
		if (!m) return p;
		var s = m[1].split(","), ok = s.length <= 20;
		for (var i = 0; ok && i < s.length; i++) ok = s[i].length <= 60 && /^[a-z0-9]+(-[a-z0-9]+)*$/.test(s[i]) && s.indexOf(s[i]) === i;
		if (!ok) return p;
		var r = /[?&]robot=([a-z0-9-]{1,60})(?:&|$)/.exec(location.search);
		return p + "?sector=" + m[1] + (r && /^[a-z0-9]+(-[a-z0-9]+)*$/.test(r[1]) && s.length === 1 ? "&robot=" + r[1] : "");
	}
	function link(phone) {
		var a = document.createElement("a");
		a.className = "rv-signin-fallback" + (phone ? " rv-signin-fallback--phone" : "");
		a.href = app + "/login?returnTo=" + encodeURIComponent(page());
		a.title = "Sign in / Join";
		a.textContent = "Sign In";
		return a;
	}
	function show() {
		if (done || document.querySelector(".rv-header-menu")) return;
		done = true;
		var n = 0;
		Array.prototype.forEach.call(document.querySelectorAll(".rv-account-corner, .site-header a.rv-signin"), function (old) {
			var item = old.closest(".ast-header-html-1, .site-header-focus-item");
			var parent = item && item.parentNode ? item.parentNode : old.parentNode;
			if (!parent || parent.querySelector(":scope > .rv-signin-fallback")) return;
			parent.insertBefore(link(false), item && item.parentNode ? item.nextSibling : old);
			n++;
		});
		var t = document.querySelector("#ast-mobile-header [data-section='section-header-mobile-trigger']");
		if (t && t.parentNode) { t.parentNode.insertBefore(link(true), t); n++; }
		document.documentElement.setAttribute("data-rv-signin-fallback", n ? "shown" : "no-place");
	}
	window.addEventListener("error", function (e) { if (e.target && e.target.id === "rv-header-menu-js") show(); }, true);
	window.addEventListener("load", function () { setTimeout(show, 2000); });
})();
JS;

/** 1.10.3: the fallback "Sign In" looks like the menu's own (public/rv-header-menu.css .rv-signin-btn: the theme's "Contact Us" button,
 *  transparent like it), sized down at Astra's 921px and 544px steps, 12px from its neighbour (6px before the phone menu button).
 *  Its colours are CSS variables (--rv-signin-color, -bg, -border, -hover-color, -hover-bg) defaulting to that look, so a site theme
 *  (a dark/light switch) can restyle it by setting them. Small phones (420px and below): the theme's phone header row has no room for
 *  a full Sign In below 416px (logo 185px + menu button + gaps), so the PHONE Sign In (this fallback and the menu's own, which these
 *  rules also cover on the website) takes no width in the row (negative margins = its width) and sits in the empty space between the
 *  logo and the menu button: a short "Sign In" (70px) from 360px, a 32px person icon below (the words stay for screen readers). The
 *  theme's row then fits the screen exactly; the logo, the menu button and Contact Us are untouched, and so is every width above 420px.
 *  Touch area: an invisible ::after makes the tap area 48px tall, 76px wide for "Sign In" and 44px for the icon. It ends where the
 *  menu button starts and never covers the button; nothing looks different. From 323px up it stays clear of the logo; at 320-322px
 *  (only 42-44px between the logo and the menu button) the icon's 44px reach over the logo's last 2px at 320px, 1px at 321px.
 *  1.10.4: from 421px to 544px the phone Sign In keeps the theme's 92x42 button; its invisible ::after makes the tap area 48px tall
 *  (3px above and below the button, its sides on the button's), so it never reaches the logo or the menu button and nothing looks
 *  different. */
const RV_CONTRIB_SIGNIN_FALLBACK_CSS = '#masthead a.rv-signin-fallback,a.rv-signin-fallback.rv-signin-fallback{display:inline-flex;align-items:center;justify-content:center;align-self:center;margin:0 0 0 12px;padding:12px 24px;border:2px solid var(--rv-signin-border,var(--ast-global-color-0,#377a00));border-radius:5px;background:var(--rv-signin-bg,transparent);color:var(--rv-signin-color,var(--ast-global-color-0,#377a00));font-family:"Rubik",sans-serif;font-size:16px;font-weight:500;line-height:1.3;letter-spacing:0;text-transform:capitalize;text-decoration:none;white-space:nowrap;box-shadow:none;transition:all .2s linear}'
	. '#masthead a.rv-signin-fallback:hover,a.rv-signin-fallback.rv-signin-fallback:hover{color:var(--rv-signin-hover-color,#fff);background:var(--rv-signin-hover-bg,var(--ast-global-color-1,#2f6a00));border-color:var(--rv-signin-hover-bg,var(--ast-global-color-1,#2f6a00))}'
	. '#masthead a.rv-signin-fallback:focus-visible,a.rv-signin-fallback.rv-signin-fallback:focus-visible{outline:2px solid transparent;box-shadow:0 0 0 3px #fff,0 0 0 6px rgba(55,122,0,.6)}'
	. '#masthead a.rv-signin-fallback--phone,a.rv-signin-fallback--phone.rv-signin-fallback{margin:0 6px 0 0}'
	. '@media (max-width:921px){#masthead a.rv-signin-fallback,a.rv-signin-fallback.rv-signin-fallback{padding:10px 24px;font-size:14px}}'
	. '@media (max-width:544px){#masthead a.rv-signin-fallback,a.rv-signin-fallback.rv-signin-fallback{padding:10px 22px;font-size:14px}}'
	. '@media (min-width:421px) and (max-width:544px){#masthead .rv-header-menu.rv-header-menu--phone a.rv-signin-btn,#masthead a.rv-signin-fallback--phone,a.rv-signin-fallback--phone.rv-signin-fallback{position:relative}#masthead .rv-header-menu.rv-header-menu--phone a.rv-signin-btn::after,#masthead a.rv-signin-fallback--phone::after,a.rv-signin-fallback--phone.rv-signin-fallback::after{content:"";position:absolute;top:-5px;right:-2px;bottom:-5px;left:-2px}}'
	. '@media (max-width:420px){#masthead .rv-header-menu.rv-header-menu--phone:has(>a.rv-signin-btn){margin:0 -6px 0 -64px;padding:0}#masthead .rv-header-menu.rv-header-menu--phone a.rv-signin-btn,#masthead a.rv-signin-fallback--phone,a.rv-signin-fallback--phone.rv-signin-fallback{position:relative;width:70px;height:40px;padding:0 6px;font-size:13px}#masthead .rv-header-menu.rv-header-menu--phone a.rv-signin-btn::after,#masthead a.rv-signin-fallback--phone::after,a.rv-signin-fallback--phone.rv-signin-fallback::after{content:"";position:absolute;top:-6px;right:-6px;bottom:-6px;left:-4px}#masthead a.rv-signin-fallback--phone,a.rv-signin-fallback--phone.rv-signin-fallback{margin:0 -6px 0 -64px}}'
	. '@media (max-width:359px){#masthead .rv-header-menu.rv-header-menu--phone:has(>a.rv-signin-btn),#masthead a.rv-signin-fallback--phone,a.rv-signin-fallback--phone.rv-signin-fallback{margin:0 -6px 0 -26px}#masthead .rv-header-menu.rv-header-menu--phone a.rv-signin-btn,#masthead a.rv-signin-fallback--phone,a.rv-signin-fallback--phone.rv-signin-fallback{width:32px;height:32px;padding:0;font-size:0}#masthead .rv-header-menu.rv-header-menu--phone a.rv-signin-btn::after,#masthead a.rv-signin-fallback--phone::after,a.rv-signin-fallback--phone.rv-signin-fallback::after{top:-10px;right:-6px;bottom:-10px;left:-10px}#masthead .rv-header-menu.rv-header-menu--phone a.rv-signin-btn::before,#masthead a.rv-signin-fallback--phone::before,a.rv-signin-fallback--phone.rv-signin-fallback::before{content:"";width:18px;height:18px;background:currentColor;-webkit-mask:url("data:image/svg+xml,%3Csvg xmlns=%27http://www.w3.org/2000/svg%27 viewBox=%270 0 24 24%27%3E%3Ccircle cx=%2712%27 cy=%278%27 r=%274%27/%3E%3Cpath d=%27M4 21a8 8 0 0 1 16 0z%27/%3E%3C/svg%3E") center/contain no-repeat;mask:url("data:image/svg+xml,%3Csvg xmlns=%27http://www.w3.org/2000/svg%27 viewBox=%270 0 24 24%27%3E%3Ccircle cx=%2712%27 cy=%278%27 r=%274%27/%3E%3Cpath d=%27M4 21a8 8 0 0 1 16 0z%27/%3E%3C/svg%3E") center/contain no-repeat}}';
add_action(
	'wp_enqueue_scripts',
	function () {
		if ( ! rv_contrib_header_menu_on() ) {
			return;
		}
		$app = rv_contrib_app_url();
		wp_enqueue_script( 'rv-header-menu', $app . '/rv-header-menu.js', array(), RV_CONTRIB_VERSION, array( 'in_footer' => true, 'strategy' => 'defer' ) );
		// the app's address for the script, should an optimiser rewrite its tag (then the script cannot read its own address)
		wp_add_inline_script( 'rv-header-menu', 'window.RVHeaderMenuApp = ' . wp_json_encode( $app ) . ';', 'before' );
		// 1.10.3: the fallback "Sign In", should the script above not load or draw no menu
		wp_add_inline_script( 'rv-header-menu', RV_CONTRIB_SIGNIN_FALLBACK_JS, 'before' );
	}
);
add_filter(
	'script_loader_tag',
	function ( $tag, $handle ) {
		if ( 'rv-header-menu' !== $handle ) {
			return $tag;
		}
		return (string) preg_replace( '#<script(?![^>]*data-no-optimize)#', '<script data-no-optimize="1" data-no-defer="1" data-cfasync="false"', (string) $tag );
	},
	10,
	2
);
add_action(
	'wp_head',
	function () {
		if ( rv_contrib_header_menu_on() ) {
			echo '<style id="rv-header-menu-early">.rv-account-corner{display:none!important}' . RV_CONTRIB_SIGNIN_FALLBACK_CSS . '</style>' . "\n"; // phpcs:ignore WordPress.Security.EscapeOutput -- fixed CSS
		}
	},
	1
);

/** The container a screen is drawn into (the script finds it by data-rv-cw). */
function rv_contrib_container( $screen ) {
	$base = rv_contrib_app_url();
	if ( '' === $base ) {
		return '<div class="rv-app"><div class="rv-panel"><div class="rv-notice rv-n-err" role="status">' . esc_html__( 'This page is not available right now. Please try again later.', 'robovalley-contribution' ) . '</div></div></div>';
	}
	return '<div class="rv-cw-root"><div data-rv-cw="' . esc_attr( $screen ) . '" data-api-base="' . esc_attr( $base ) . '"></div></div>';
}

add_shortcode(
	'rv_contribution_form',
	function () {
		return rv_contrib_container( 'form' );
	}
);

add_shortcode(
	'rv_community_ideas',
	function () {
		return rv_contrib_container( 'site' );
	}
);

/* Tell administrators when the app address is missing or (1.10.3) is this website's own address, with the value to set. Only in
   wp-admin and only to administrators (manage_options): visitors never see it. Meanwhile the website keeps the theme's own Sign In
   (the header script is not loaded) and visitors see a plain "not available" note where a screen needs the app. */
add_action(
	'admin_notices',
	function () {
		if ( ! current_user_can( 'manage_options' ) ) {
			return;
		}
		$problem = rv_contrib_app_url_problem();
		if ( '' === $problem ) {
			return;
		}
		$expected = rv_contrib_expected_app_url();
		$now      = 'missing' === $problem
			? __( 'is not set', 'robovalley-contribution' )
			/* translators: %s: the address set now */
			: sprintf( __( 'is %s, this website\'s own address', 'robovalley-contribution' ), rv_contrib_app_url() );
		$text = sprintf(
			/* translators: 1: what is set now, 2: the expected address, 3: the line for wp-config.php */
			__( 'RoboValley Contribution: the app address (RV_CONTRIBUTION_APP_URL) %1$s. It must be the RoboValley app\'s own address: expected %2$s. Set it in wp-config.php: %3$s then purge the page cache (LiteSpeed: Purge All). Until then the header shows the theme\'s own Sign In, not the RoboValley account menu.', 'robovalley-contribution' ),
			$now,
			$expected,
			"define( 'RV_CONTRIBUTION_APP_URL', '" . $expected . "' );"
		);
		echo '<div class="notice notice-error" id="rv-contrib-app-url-notice"><p>' . esc_html( $text ) . '</p></div>';
	}
);

/* ---------------------------------------------------------------- the switch-over (one setting, off by default) */

/** The current form's pages (the current Contribute plugin's slugs: RV_CONTRIBUTION_PAGES or its defaults); never a contact page. */
function rv_contrib_old_slugs() {
	$raw = defined( 'RV_CONTRIBUTION_PAGES' ) ? (string) RV_CONTRIBUTION_PAGES : 'contribute-now,contribution,contributor';
	$out = array();
	foreach ( explode( ',', $raw ) as $s ) {
		$s = sanitize_title( $s );
		if ( '' !== $s && ! in_array( $s, array( 'contact-us', 'contact', 'share-your-idea', 'community-ideas' ), true ) ) {
			$out[] = $s;
		}
	}
	return array_values( array_unique( $out ) );
}

/** The new form's address, only while its page is public. '' otherwise (then nothing is redirected or rewritten). */
function rv_contrib_form_url() {
	$id = (int) get_option( 'rv_contrib_page_form', 0 );
	return ( $id && 'publish' === get_post_status( $id ) ) ? (string) get_permalink( $id ) : '';
}

/** "?sector=" kept from the old address: one sector slug (the first, if several were given), cleaned. */
function rv_contrib_sector_arg( $raw ) {
	$first = explode( ',', (string) $raw );
	return sanitize_title( $first[0] );
}

/* Switched over: the current form's pages send visitors to "Share Your Idea" (301, never cached by browsers or caches, so switching
   off takes effect at once). Not in wp-admin, AJAX or previews. */
add_action(
	'template_redirect',
	function () {
		if ( ! rv_contrib_switched() || is_admin() || wp_doing_ajax() || is_preview() ) {
			return;
		}
		$slugs = rv_contrib_old_slugs();
		if ( empty( $slugs ) || ! is_page( $slugs ) ) {
			return;
		}
		$to = rv_contrib_form_url();
		if ( '' === $to ) {
			return;
		}
		// A public link, read only: no nonce.
		$sector = isset( $_GET['sector'] ) ? rv_contrib_sector_arg( wp_unslash( (string) $_GET['sector'] ) ) : '';
		if ( '' !== $sector ) {
			$to = add_query_arg( 'sector', $sector, $to );
		}
		// a sector page's button on a page cached before the switch-over: keep the field, the resource and the way back
		$field = isset( $_GET['field'] ) ? sanitize_title( wp_unslash( (string) $_GET['field'] ) ) : '';
		if ( '' !== $field ) {
			$to = add_query_arg( 'field', $field, $to );
		}
		$path = isset( $_GET['resource_path'] ) ? mb_substr( sanitize_text_field( wp_unslash( (string) $_GET['resource_path'] ) ), 0, 300 ) : '';
		if ( '' !== $path ) {
			$to = add_query_arg( 'resource_path', rawurlencode( $path ), $to );
		}
		foreach ( array( 'resource_url', 'return_to' ) as $arg ) {
			$u = isset( $_GET[ $arg ] ) ? esc_url_raw( wp_unslash( (string) $_GET[ $arg ] ), array( 'http', 'https' ) ) : '';
			if ( '' !== $u && strlen( $u ) <= 2048 ) {
				$to = add_query_arg( $arg, rawurlencode( $u ), $to );
			}
		}
		// 1.9.0: the kind ("+ Suggest a field" opens a Suggestion) and source=directory (a RoboValley Directory page), exact values only
		$kind = isset( $_GET['kind'] ) ? (string) wp_unslash( $_GET['kind'] ) : ''; // phpcs:ignore WordPress.Security.ValidatedSanitizedInput.InputNotSanitized -- compared with a fixed list
		if ( in_array( $kind, array( 'New idea', 'Modification', 'Suggestion', 'Enhancement of existing feature' ), true ) ) {
			$to = add_query_arg( 'kind', rawurlencode( $kind ), $to );
		}
		if ( isset( $_GET['source'] ) && 'directory' === (string) wp_unslash( $_GET['source'] ) ) { // phpcs:ignore WordPress.Security.ValidatedSanitizedInput.InputNotSanitized -- compared with one value
			$to = add_query_arg( 'source', 'directory', $to );
		}
		if ( ! defined( 'DONOTCACHEPAGE' ) ) {
			define( 'DONOTCACHEPAGE', true );
		}
		nocache_headers();
		header( 'Cache-Control: no-store, max-age=0', true );
		wp_safe_redirect( $to, 301, 'RoboValley Contribution' );
		exit;
	},
	1
);

/* The "Contribute to this sector" button the current Contribute form prints into the page content (priority 1000; seen where the
   page has no header button, e.g. without JavaScript) goes through the app like every other button (1.8.0): with the contribute
   flow that is live ("Share Your Idea" once switched over, otherwise the current form) and its sector. Only that button's address
   changes. */
add_filter(
	'the_content',
	function ( $content ) {
		if ( false === strpos( (string) $content, 'rv-c2-sector-btn' ) || ! function_exists( 'rv_contrib_fields_form_url' ) ) {
			return $content;
		}
		$form = rv_contrib_fields_form_url();
		return preg_replace_callback(
			'#(<a class="rv-c2-sector-btn" href=")([^"]*)(")#',
			function ( $m ) use ( $form ) {
				$query = (string) wp_parse_url( html_entity_decode( $m[2] ), PHP_URL_QUERY );
				parse_str( $query, $args );
				$sector = isset( $args['sector'] ) ? rv_contrib_sector_arg( $args['sector'] ) : '';
				return $m[1] . esc_url( rv_contrib_route_url( $form, '' !== $sector ? array( 'sector' => $sector ) : array() ) ) . $m[3];
			},
			$content
		);
	},
	1001
);

/* The setting itself: Settings > Contribution workflow, one checkbox, administrators only. */
add_action(
	'admin_init',
	function () {
		register_setting(
			'rv_contrib',
			RV_CONTRIB_SWITCH,
			array(
				'type'              => 'string',
				'default'           => '0',
				'sanitize_callback' => 'rv_contrib_sanitize_switch',
			)
		);
	}
);
function rv_contrib_sanitize_switch( $v ) {
	return '1' === (string) $v ? '1' : '0';
}
function rv_contrib_apply_visibility_after_save() {
	rv_contrib_apply_visibility();
}
add_action( 'update_option_' . RV_CONTRIB_SWITCH, 'rv_contrib_apply_visibility_after_save' );
add_action( 'add_option_' . RV_CONTRIB_SWITCH, 'rv_contrib_apply_visibility_after_save' );
add_action(
	'admin_menu',
	function () {
		add_options_page( 'Contribution workflow', 'Contribution workflow', 'manage_options', 'rv-contribution-workflow', 'rv_contrib_settings_page' );
	}
);
function rv_contrib_settings_page() {
	if ( ! current_user_can( 'manage_options' ) ) {
		return;
	}
	$on    = rv_contrib_switched();
	$state = $on ? __( 'switched over: the new workflow is live', 'robovalley-contribution' ) : __( 'not switched over: the current Contribute form is live', 'robovalley-contribution' );
	echo '<div class="wrap"><h1>' . esc_html__( 'Contribution workflow', 'robovalley-contribution' ) . '</h1>';
	echo '<p>' . esc_html__( 'Now:', 'robovalley-contribution' ) . ' <strong>' . esc_html( $state ) . '</strong></p>';
	echo '<form method="post" action="options.php">';
	settings_fields( 'rv_contrib' );
	echo '<p><label><input type="checkbox" name="' . esc_attr( RV_CONTRIB_SWITCH ) . '" value="1" ' . checked( $on, true, false ) . '> ' . esc_html__( 'Switch over to the new contribution workflow', 'robovalley-contribution' ) . '</label></p>';
	echo '<p>' . esc_html__( 'When ON: "Share Your Idea" and "Community Ideas" are public, the current form pages send visitors to "Share Your Idea" (keeping the sector), and "Contribute to this sector" opens the new form. When OFF: exactly today\'s behaviour (the two pages are private again). Purge the site cache after changing it.', 'robovalley-contribution' ) . '</p>';
	echo rv_contrib_fields_settings_html(); // phpcs:ignore WordPress.Security.EscapeOutput.OutputNotEscaped -- built from escaped parts
	submit_button();
	echo '</form>';
	echo '</div>';
}
