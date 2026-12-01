<?php
/**
 * Uninstall: keeps everything by default. The ideas, the fields and every contribution live in the RoboValley app and are never
 * touched from here; this plugin stores only a few options and its pages. Only when RV_CONTRIB_UNINSTALL_DELETE is defined as true in
 * wp-config.php are the plugin's own options removed (including the three that 1.6.0-1.8.0 kept for the plugin field reporting,
 * removed in 1.9.0). Pages are never deleted automatically: an administrator decides that in Pages.
 */
if ( ! defined( 'WP_UNINSTALL_PLUGIN' ) ) {
	exit;
}
if ( defined( 'RV_CONTRIB_UNINSTALL_DELETE' ) && true === RV_CONTRIB_UNINSTALL_DELETE ) {
	foreach ( array( 'rv_contrib_setup_version', 'rv_contrib_page_form', 'rv_contrib_page_ideas', 'rv_contrib_switch_over', 'rv_contrib_fields_off',
		'rvd_db_version', 'rv_contrib_plugin_sync', 'rv_contrib_plugin_files', 'rv_contrib_uninstalled', 'rv_contrib_old_form_retired' ) as $option ) {
		delete_option( $option );
	}
}
