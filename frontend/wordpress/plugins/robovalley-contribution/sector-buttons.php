<?php
/**
 * RoboValley Contribution: "+ Contribute to this sector" on EVERY sector heading of the website (1.9.0: both sections, Robots by
 * Sector AND RoboValley Directory; each sector page's title, and each sector's heading on the pages that list sectors), and a
 * "Contribute to this sector" button on EVERY field (section) of the sector pages.
 *
 * THE INJECTION HOOKS LIVE HERE. Do not remove them; nothing else adds these buttons and no page or field markup contains them:
 *   1. rv_contrib_sector_context()  which pages, decided on the server for the page being viewed (current AND future sectors):
 *        * a SECTOR PAGE: a page the RV Sector Bar links a sector (pill) to, its tab deciding the section (rv_pill_group: robots or
 *          directory); or any child page of a section's page: RV_CONTRIBUTION_SECTOR_PARENT (default robots-by-sector) for Robots by
 *          Sector, RV_CONTRIBUTION_DIRECTORY_PARENT (default robovalley-directory) for the RoboValley Directory;
 *        * a LIST PAGE: a section's page itself (it lists that section's sectors: its child pages and the bar's pills of that tab).
 *      Filters: rv_contrib_sector_slug (name another page a sector page), rv_contrib_sector_group, rv_contrib_sector_list (the
 *      sectors a list page shows), rv_contrib_heading_selectors (more heading selectors for list pages).
 *   2. the_content, priority PHP_INT_MAX - 10 (late, so other plugins' content filters and page builders have run first): wraps the
 *      page content in <div class="rv-fields-root" data-rv-sector="..."> (a sector page) or <div class="rv-sector-list-root"> (a list
 *      page) so the script knows the content area.
 *   3. wp_enqueue_scripts (late): assets/js/rv-sector.js (generated from public/cw/js/sector.js + fields.js) and
 *      assets/css/rv-sector.css (a copy of public/cw/sector.css), with the configuration; wp_print_footer_scripts at PHP_INT_MAX prints
 *      them anyway if another plugin dequeued them.
 * The script puts THE heading row (.rv-sector-headrow: the heading and its grey description on the left, the outlined
 * .rv-contribute-btn on the right, vertically centred; full width below on phones) on the page title of a sector page and on every
 * sector's heading of a list page, one sticky button on every field of a sector page, and puts them back after any change to the
 * page (MutationObserver), so sectors and fields added later (an approved "Suggest a field", a plugin, a re-render) get one without
 * any code for them.
 * A field: an element with data-rv-field="<id>" (the contract for plugins), a top-level section of the page content (Elementor
 * sections and containers, Gutenberg groups, <section>), or any selector added with the rv_contrib_field_selectors filter.
 * Shown to every visitor and every role. The buttons go through the app's /contribute address (rv_contrib_route_url), which routes by
 * role on the server (1.9.0): administrators to Admin > Moderation (that sector and field), moderators to Moderation (their sectors),
 * members to the contribute flow that is live (the current form; "Share Your Idea" once switched over) with ?sector=<sector> (and
 * ?field=<field id>, and source=directory from a RoboValley Directory page) and the page to come back to; visitors sign in first.
 * The ONLY way to hide a field's button: Settings > Contribution workflow > "Fields without the button". A heading's button is never
 * hidden.
 */

if ( ! defined( 'ABSPATH' ) ) {
	exit;
}

const RV_CONTRIB_FIELDS_OFF = 'rv_contrib_fields_off';

/** The two sections of the website that have sector pages, by the RV Sector Bar's tab keys. */
function rv_contrib_sections() {
	return array(
		'robots'    => array(
			'name'   => 'Robots by Sector',
			'parent' => defined( 'RV_CONTRIBUTION_SECTOR_PARENT' ) ? sanitize_title( (string) RV_CONTRIBUTION_SECTOR_PARENT ) : 'robots-by-sector',
		),
		'directory' => array(
			'name'   => 'RoboValley Directory',
			'parent' => defined( 'RV_CONTRIBUTION_DIRECTORY_PARENT' ) ? sanitize_title( (string) RV_CONTRIBUTION_DIRECTORY_PARENT ) : 'robovalley-directory',
		),
	);
}

/** A title as plain text: no tags, entities decoded ("Agriculture &#038; Dairy" is "Agriculture & Dairy"), spaces collapsed. */
function rv_contrib_plain_title( $title ) {
	return trim( preg_replace( '/\s+/u', ' ', html_entity_decode( wp_strip_all_tags( (string) $title ), ENT_QUOTES, 'UTF-8' ) ) );
}

/** The RV Sector Bar's sectors (pills) with a linked page, in the bar's order: array of array( group, slug, name (the page's title),
 *  names (the page's title and the pill's label), url, page ). */
function rv_contrib_bar_sectors() {
	static $out = null;
	if ( null !== $out ) {
		return $out;
	}
	$out = array();
	if ( ! post_type_exists( 'rv_sector' ) ) {
		return $out;
	}
	$sections = rv_contrib_sections();
	$posts    = get_posts(
		array(
			'post_type'      => 'rv_sector',
			'post_status'    => 'publish',
			'posts_per_page' => 300,
			'orderby'        => array(
				'menu_order' => 'ASC',
				'title'      => 'ASC',
			),
			'no_found_rows'  => true,
		)
	);
	foreach ( $posts as $p ) {
		$group = (string) get_post_meta( $p->ID, 'rv_pill_group', true );
		if ( 'tab' === $group ) {
			continue; // a tab's label, not a sector
		}
		$group = isset( $sections[ $group ] ) ? $group : 'robots'; // the bar's own rule: an unknown tab is Robots
		$page  = get_post( (int) get_post_meta( $p->ID, 'rv_linked_page', true ) );
		if ( ! ( $page instanceof WP_Post ) || 'publish' !== $page->post_status ) {
			continue;
		}
		$name  = rv_contrib_plain_title( $page->post_title );
		$out[] = array(
			'group' => $group,
			'slug'  => sanitize_title( $page->post_name ),
			'name'  => $name,
			'names' => array_values( array_unique( array_filter( array( $name, rv_contrib_plain_title( $p->post_title ) ), 'strlen' ) ) ),
			'url'   => (string) get_permalink( $page ),
			'page'  => (int) $page->ID,
		);
	}
	return $out;
}

/** A name compared loosely: "Agriculture & Dairy" = "agriculture and dairy". */
function rv_contrib_name_key( $name ) {
	return trim( preg_replace( '/[^a-z0-9]+/', ' ', strtolower( str_replace( '&', ' and ', rv_contrib_plain_title( $name ) ) ) ) );
}

/**
 * The app's sector slug for a sector page: its own slug on Robots by Sector. A RoboValley Directory page has no slug of its own in
 * the app, so it takes the slug of the Robots by Sector sector with one of the same names (its page title or its pill's label), else
 * its own.
 */
function rv_contrib_app_sector_slug( $group, $slug, $names ) {
	if ( 'directory' !== $group ) {
		return $slug;
	}
	$keys = array_filter( array_map( 'rv_contrib_name_key', (array) $names ), 'strlen' );
	foreach ( rv_contrib_robots_sectors() as $s ) {
		if ( array_intersect( $keys, array_map( 'rv_contrib_name_key', $s['names'] ) ) ) {
			return $s['slug'];
		}
	}
	return $slug;
}

/** The pages listed as sectors of one section: the section page's published child pages, and the bar's pills of that tab; each with
 *  every name it goes by (a heading may use the page's title or the pill's label). */
function rv_contrib_section_sectors( $group, $section_page_id ) {
	$out = array();
	foreach ( rv_contrib_bar_sectors() as $s ) {
		if ( $s['group'] !== $group ) {
			continue;
		}
		if ( isset( $out[ $s['slug'] ] ) ) {
			$out[ $s['slug'] ]['names'] = array_values( array_unique( array_merge( $out[ $s['slug'] ]['names'], $s['names'] ) ) );
			continue;
		}
		$out[ $s['slug'] ] = array(
			'slug'  => $s['slug'],
			'name'  => $s['name'],
			'names' => $s['names'],
			'url'   => $s['url'],
		);
	}
	if ( $section_page_id ) {
		$children = get_pages(
			array(
				'parent'      => (int) $section_page_id,
				'post_status' => 'publish',
				'sort_column' => 'menu_order,post_title',
			)
		);
		foreach ( (array) $children as $c ) {
			$slug = sanitize_title( $c->post_name );
			$name = rv_contrib_plain_title( $c->post_title );
			if ( isset( $out[ $slug ] ) ) {
				$out[ $slug ]['names'] = array_values( array_unique( array_merge( $out[ $slug ]['names'], array( $name ) ) ) );
			} else {
				$out[ $slug ] = array(
					'slug'  => $slug,
					'name'  => $name,
					'names' => array( $name ),
					'url'   => (string) get_permalink( $c ),
				);
			}
		}
	}
	return array_values( $out );
}

/** Robots by Sector's sectors (used to give a Directory page the app's slug of the same sector). */
function rv_contrib_robots_sectors() {
	static $out = null;
	if ( null === $out ) {
		$sections = rv_contrib_sections();
		$page     = get_page_by_path( $sections['robots']['parent'], OBJECT, 'page' );
		$out      = rv_contrib_section_sectors( 'robots', $page instanceof WP_Post ? (int) $page->ID : 0 );
	}
	return $out;
}

/**
 * Where the page being viewed sits in the website's two sector sections, or null (not a sector page, not a list page):
 *   array( 'kind' => 'page' | 'list', 'group' => 'robots' | 'directory', 'slug' => the app's sector slug ('' on a list page),
 *          'name' => the page title, 'sectors' => list pages only: array( slug, name, url ) for every sector the page lists )
 * Decided per request from the page itself, so a sector published later is covered at once (see the file's header).
 */
function rv_contrib_sector_context() {
	static $ctx = null;
	static $for = null;
	$id = (int) get_queried_object_id();
	if ( $for === $id && null !== $ctx ) {
		return $ctx ? $ctx : null;
	}
	$for      = $id;
	$ctx      = false;
	$sections = rv_contrib_sections();
	$page     = is_page() ? get_queried_object() : null;
	$group    = '';
	$kind     = '';
	if ( $page instanceof WP_Post ) {
		// a section's page itself: it lists that section's sectors
		foreach ( $sections as $key => $sec ) {
			if ( $page->post_name === $sec['parent'] ) {
				$group = $key;
				$kind  = 'list';
			}
		}
		// a sector page: the bar links a sector (pill) to it, its tab deciding the section; or a child page of a section's page
		if ( '' === $kind ) {
			foreach ( rv_contrib_bar_sectors() as $s ) {
				if ( $s['page'] === (int) $page->ID ) {
					$group = $s['group'];
					$kind  = 'page';
					break;
				}
			}
		}
		if ( '' === $kind && $page->post_parent ) {
			$parent = get_post( $page->post_parent );
			foreach ( $sections as $key => $sec ) {
				if ( $parent instanceof WP_Post && $parent->post_name === $sec['parent'] ) {
					$group = $key;
					$kind  = 'page';
				}
			}
		}
	}
	$own   = ( 'page' === $kind && $page instanceof WP_Post ) ? sanitize_title( $page->post_name ) : '';
	$name  = $page instanceof WP_Post ? rv_contrib_plain_title( $page->post_title ) : '';
	$names = array( $name );
	foreach ( rv_contrib_bar_sectors() as $s ) {
		if ( $page instanceof WP_Post && $s['page'] === (int) $page->ID ) {
			$names = array_merge( $names, $s['names'] );
		}
	}
	$slug = '' !== $own ? rv_contrib_app_sector_slug( $group, $own, $names ) : '';
	// another plugin may name more pages (or other pages) as sector pages
	$filtered = sanitize_title( (string) apply_filters( 'rv_contrib_sector_slug', $slug ) );
	if ( '' !== $filtered ) {
		$slug = $filtered;
		$kind = 'page';
	} elseif ( 'page' === $kind ) {
		$kind = ''; // the filter took the page away
	}
	if ( '' === $kind ) {
		return null;
	}
	$group = (string) apply_filters( 'rv_contrib_sector_group', '' !== $group ? $group : 'robots', $page );
	$group = isset( $sections[ $group ] ) ? $group : 'robots';
	$ctx   = array(
		'kind'    => $kind,
		'group'   => $group,
		'slug'    => 'page' === $kind ? $slug : '',
		'name'    => $name,
		'sectors' => array(),
	);
	if ( 'list' === $kind ) {
		$list = rv_contrib_section_sectors( $group, $page instanceof WP_Post ? (int) $page->ID : 0 );
		foreach ( $list as $i => $s ) {
			$list[ $i ]['slug'] = rv_contrib_app_sector_slug( $group, $s['slug'], $s['names'] );
		}
		$ctx['sectors'] = array_values( (array) apply_filters( 'rv_contrib_sector_list', $list, $group ) );
	}
	return $ctx;
}

/** The sector slug of this page when it is a SECTOR page of either section, or '' (kept for the code that asks only this). */
function rv_contrib_fields_page_slug() {
	$c = rv_contrib_sector_context();
	return ( $c && 'page' === $c['kind'] ) ? $c['slug'] : '';
}

/** The fields an administrator turned the button off for: "<field id>" or "<sector>/<field id>", cleaned. */
function rv_contrib_fields_off() {
	$raw = get_option( RV_CONTRIB_FIELDS_OFF, array() );
	return rv_contrib_sanitize_fields_off( is_array( $raw ) ? $raw : explode( "\n", (string) $raw ) );
}
function rv_contrib_sanitize_fields_off( $v ) {
	$lines = is_array( $v ) ? $v : preg_split( '/[\r\n,]+/', (string) $v );
	$out   = array();
	foreach ( $lines as $line ) {
		$parts = array_map( 'sanitize_title', explode( '/', trim( (string) $line ), 2 ) );
		$id    = implode( '/', array_filter( $parts, 'strlen' ) );
		if ( '' !== $id ) {
			$out[] = $id;
		}
	}
	return array_values( array_unique( array_slice( $out, 0, 500 ) ) );
}

/** The contribute flow that is live: "Share Your Idea" once switched over, otherwise the current form's page. */
function rv_contrib_fields_form_url() {
	$new = rv_contrib_switched() ? rv_contrib_form_url() : '';
	if ( '' !== $new ) {
		return $new;
	}
	$slugs = rv_contrib_old_slugs();
	return home_url( '/' . ( $slugs ? $slugs[0] : 'contribute-now' ) . '/' );
}

/** What the script needs (printed before it). */
function rv_contrib_fields_config() {
	$c         = rv_contrib_sector_context();
	$selectors = apply_filters( 'rv_contrib_field_selectors', array() );
	$headings  = apply_filters( 'rv_contrib_heading_selectors', array() );
	$sectors   = array();
	foreach ( ( $c ? $c['sectors'] : array() ) as $s ) {
		$sectors[] = array(
			'slug'  => sanitize_title( (string) $s['slug'] ),
			'name'  => rv_contrib_plain_title( $s['name'] ),
			'names' => array_values( array_map( 'rv_contrib_plain_title', isset( $s['names'] ) ? (array) $s['names'] : array( $s['name'] ) ) ),
			'url'   => esc_url_raw( (string) $s['url'] ),
		);
	}
	return array(
		'kind'             => $c ? $c['kind'] : '',
		'group'            => $c ? $c['group'] : 'robots',
		'source'           => ( $c && 'directory' === $c['group'] ) ? 'directory' : '',
		'sector'           => rv_contrib_fields_page_slug(),
		'sectorName'       => $c ? $c['name'] : '',
		'sectors'          => $sectors,
		'form'             => esc_url_raw( rv_contrib_route_url( rv_contrib_fields_form_url() ) ), // the app routes by role
		'off'              => rv_contrib_fields_off(),
		'selectors'        => array_values( array_filter( array_map( 'strval', is_array( $selectors ) ? $selectors : array() ) ) ),
		'headingSelectors' => array_values( array_filter( array_map( 'strval', is_array( $headings ) ? $headings : array() ) ) ),
	);
}

/* 2. The content area, marked late so other plugins' content filters (and builders such as Elementor) have run first. */
add_filter(
	'the_content',
	function ( $content ) {
		$c = rv_contrib_sector_context();
		if ( ! $c || ! in_the_loop() || ! is_main_query() || false !== strpos( (string) $content, 'rv-fields-root' ) || false !== strpos( (string) $content, 'rv-sector-list-root' ) ) {
			return $content;
		}
		if ( 'list' === $c['kind'] ) {
			return '<div class="rv-sector-list-root" data-rv-sector-group="' . esc_attr( $c['group'] ) . '">' . $content . '</div>';
		}
		return '<div class="rv-fields-root" data-rv-sector="' . esc_attr( $c['slug'] ) . '" data-rv-sector-group="' . esc_attr( $c['group'] ) . '">' . $content . '</div>';
	},
	PHP_INT_MAX - 10
);

/* The section and the kind of page, for the theme and for other plugins' styles: rv-sector-page or rv-sector-list, rv-sector-robots
   or rv-sector-directory. */
add_filter(
	'body_class',
	function ( $classes ) {
		$c = rv_contrib_sector_context();
		if ( $c ) {
			$classes[] = 'list' === $c['kind'] ? 'rv-sector-list' : 'rv-sector-page';
			$classes[] = 'rv-sector-' . $c['group'];
		}
		return $classes;
	}
);

/* 3. The script and the stylesheet, on sector pages and list pages only, with the plugin's version (a cache purge serves the new files). */
add_action(
	'wp_enqueue_scripts',
	function () {
		if ( ! rv_contrib_sector_context() ) {
			return;
		}
		wp_enqueue_style( 'rv-sector', plugins_url( 'assets/css/rv-sector.css', __FILE__ ), array(), RV_CONTRIB_VERSION );
		wp_enqueue_script( 'rv-sector', plugins_url( 'assets/js/rv-sector.js', __FILE__ ), array(), RV_CONTRIB_VERSION, true );
		wp_add_inline_script( 'rv-sector', 'window.rvContribFields = ' . wp_json_encode( rv_contrib_fields_config() ) . ';', 'before' );
	},
	PHP_INT_MAX - 10
);

/* If another plugin dequeued them, print them anyway (the buttons must not depend on other plugins' asset settings). */
add_action(
	'wp_print_footer_scripts',
	function () {
		if ( ! rv_contrib_sector_context() || wp_script_is( 'rv-sector', 'done' ) ) {
			return;
		}
		echo '<link rel="stylesheet" id="rv-sector-fallback-css" href="' . esc_url( add_query_arg( 'ver', RV_CONTRIB_VERSION, plugins_url( 'assets/css/rv-sector.css', __FILE__ ) ) ) . '">' . "\n";
		echo '<script id="rv-sector-fallback-config">window.rvContribFields = ' . wp_json_encode( rv_contrib_fields_config() ) . ';</script>' . "\n";
		echo '<script id="rv-sector-fallback-js" src="' . esc_url( add_query_arg( 'ver', RV_CONTRIB_VERSION, plugins_url( 'assets/js/rv-sector.js', __FILE__ ) ) ) . '"></script>' . "\n";
	},
	PHP_INT_MAX
);

/* The per-field setting (administrators only), shown on the plugin's settings page. */
add_action(
	'admin_init',
	function () {
		register_setting(
			'rv_contrib',
			RV_CONTRIB_FIELDS_OFF,
			array(
				'type'              => 'array',
				'default'           => array(),
				'sanitize_callback' => 'rv_contrib_sanitize_fields_off',
			)
		);
	}
);

/** The settings rows for the plugin's settings page. */
function rv_contrib_fields_settings_html() {
	$off = implode( "\n", rv_contrib_fields_off() );
	return '<h2>' . esc_html__( '"Contribute to this sector" buttons', 'robovalley-contribution' ) . '</h2>'
		. '<p>' . esc_html__( 'Every sector heading shows "+ Contribute to this sector" on its right, in Robots by Sector and in the RoboValley Directory (each sector page\'s title and each sector on the pages that list them), and every field (section) of a sector page shows a sticky "Contribute to this sector" button, also sectors and fields added later. All are on by default. To turn the button off for one field, list the field here: one per line, as <field id> (every sector) or <sector>/<field id>. The field id is shown in the page as data-rv-field-id.', 'robovalley-contribution' ) . '</p>'
		. '<p><label for="rv-contrib-fields-off"><strong>' . esc_html__( 'Fields without the button', 'robovalley-contribution' ) . '</strong></label><br>'
		. '<textarea id="rv-contrib-fields-off" name="' . esc_attr( RV_CONTRIB_FIELDS_OFF ) . '" rows="5" cols="60">' . esc_textarea( $off ) . '</textarea></p>';
}
