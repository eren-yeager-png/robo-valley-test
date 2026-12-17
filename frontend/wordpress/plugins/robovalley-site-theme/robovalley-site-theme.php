<?php
/**
 * Plugin Name: RoboValley Site Theme
 * Description: A dark theme for the website, with an Auto / Light / Dark switch at the bottom left. Auto follows the visitor's device setting; a choice made with the switch is remembered in that browser only (localStorage: no cookie, nothing stored on the server). Light is the site exactly as it is. Website only: nothing is loaded in wp-admin, on the sign-in page, or in the Elementor editor and its preview. Deactivate it and the site is exactly as it was.
 * Version: 1.0.0
 * Requires at least: 6.4
 * Requires PHP: 7.4
 * Author: RoboValley
 * License: GPL-2.0-or-later
 * Text Domain: robovalley-site-theme
 *
 * HOW IT WORKS
 * - A tiny script printed first in <head> (before any stylesheet, so the wrong theme never flashes) sets ONE attribute:
 *   <html data-rv-theme="dark"> or <html data-rv-theme="light">. It reads the saved choice (localStorage "rv-theme"), else the
 *   device setting (prefers-color-scheme).
 * - assets/site-theme.css: every dark rule starts with html[data-rv-theme="dark"]; light has no rules at all (only the switch's own
 *   look). Dark re-points the colour variables the site already uses (Astra's global colours and the RoboValley plugins' own
 *   variables) and adds a few scoped rules where a plugin hard-codes a colour that would be unreadable. Colours only: no sizes,
 *   spacing, layout or behaviour, and no !important.
 * - assets/site-theme.js adds the switch (the plugin's only markup) and keeps the attribute in step with the device setting while
 *   the visitor has not chosen.
 *
 * Nothing is stored: no option, no table, no cookie, no user meta. Deactivating removes everything (the attribute is only set by the
 * plugin's own script); uninstall.php has nothing to delete.
 *
 * LiteSpeed Cache: the early script carries data-no-optimize / data-no-defer, and README.txt lists the exclusions to add (Load JS
 * Deferred / Delay JS, and the Unique CSS allowlist), so it always runs before paint and the dark rules are never stripped.
 */

if ( ! defined( 'ABSPATH' ) ) {
	exit;
}

const RV_SITE_THEME_VERSION = '1.0.0';

/**
 * Whether this request is a normal website page the theme should be on. Off in wp-admin (the Elementor editor is there), for AJAX,
 * cron, REST, feeds and embeds, in the Elementor preview (the editor's canvas) and in the Customizer preview.
 *
 * @return bool
 */
function rv_site_theme_is_on() {
	if ( is_admin() || wp_doing_ajax() || wp_doing_cron() || ( defined( 'REST_REQUEST' ) && REST_REQUEST ) ) {
		return false;
	}
	if ( is_feed() || is_embed() || is_customize_preview() ) {
		return false;
	}
	// The Elementor editor's canvas loads the page with ?elementor-preview=<id>; Elementor's own check covers its other previews.
	if ( isset( $_GET['elementor-preview'] ) ) { // phpcs:ignore WordPress.Security.NonceVerification.Recommended -- only read to stay off
		return false;
	}
	if ( class_exists( '\Elementor\Plugin' ) && isset( \Elementor\Plugin::$instance->preview ) && is_object( \Elementor\Plugin::$instance->preview )
		&& method_exists( \Elementor\Plugin::$instance->preview, 'is_preview_mode' ) && \Elementor\Plugin::$instance->preview->is_preview_mode() ) {
		return false;
	}
	/**
	 * Filters whether the site theme (the early script, the stylesheet and the switch) is added to this page.
	 *
	 * @param bool $on True on website pages.
	 */
	return (bool) apply_filters( 'rv_site_theme_enabled', true );
}

/**
 * The early script: first thing in <head>, before any stylesheet, so the page is painted in the right theme straight away.
 * data-no-optimize / data-no-defer keep LiteSpeed Cache (and data-cfasync Cloudflare Rocket Loader) from moving or delaying it.
 */
function rv_site_theme_early_script() {
	if ( ! rv_site_theme_is_on() ) {
		return;
	}
	$js = '(function(d,w){var t=null;try{t=w.localStorage.getItem("rv-theme")}catch(e){}'
		. 'if(t!=="dark"&&t!=="light"){t=w.matchMedia&&w.matchMedia("(prefers-color-scheme: dark)").matches?"dark":"light"}'
		. 'd.documentElement.setAttribute("data-rv-theme",t)})(document,window);';
	wp_print_inline_script_tag(
		$js,
		array(
			'id'               => 'rv-site-theme-early',
			'data-no-optimize' => '1',
			'data-no-defer'    => '1',
			'data-cfasync'     => 'false',
		)
	);
}
add_action( 'wp_head', 'rv_site_theme_early_script', -1000 );

/**
 * The stylesheet and the switch script, late, so the dark rules come after the theme's and the plugins' own styles.
 */
function rv_site_theme_assets() {
	if ( ! rv_site_theme_is_on() ) {
		return;
	}
	$url = plugin_dir_url( __FILE__ ) . 'assets/';
	wp_enqueue_style( 'rv-site-theme', $url . 'site-theme.css', array(), RV_SITE_THEME_VERSION );
	wp_enqueue_script( 'rv-site-theme', $url . 'site-theme.js', array(), RV_SITE_THEME_VERSION, array( 'in_footer' => true, 'strategy' => 'defer' ) );
}
add_action( 'wp_enqueue_scripts', 'rv_site_theme_assets', 999 );
