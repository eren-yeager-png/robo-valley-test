<?php
/**
 * Fields that OTHER plugins add to sectors (RoboValley Contribution 1.6.0, the Contribution Portal's Phase C).
 *
 * HOW ANOTHER PLUGIN REGISTERS ITS FIELDS (the whole API; nothing else is needed):
 *
 *   add_action( 'rv_contribution_register_plugins', function () {
 *       if ( ! function_exists( 'rv_contribution_register_fields' ) ) {
 *           return; // RoboValley Contribution is not active
 *       }
 *       rv_contribution_register_fields( 'classroom-kit', array(
 *           'name'        => 'Classroom Kit',                 // shown on the portal's Plugins page
 *           'version'     => '1.0.0',
 *           'description' => 'Adds robot kit fields to the Education sector.',
 *           'file'        => __FILE__,                        // so that deleting this plugin archives its fields
 *           'fields'      => array(
 *               array( 'sector' => 'education', 'slug' => 'kit-finder', 'name' => 'Kit finder', 'description' => 'Find kits to borrow.' ),
 *           ),
 *       ) );
 *   } );
 *
 *   or the filter: add_filter( 'rv_contribution_plugin_fields', function ( $plugins ) { $plugins['classroom-kit'] = array( ... ); return $plugins; } );
 *
 *   key      lower-case letters, digits, - and _ (up to 60), the plugin's own and never changed
 *   sector   the sector's link code in the portal (e.g. education); slug optional (made from the name); name 2-80 characters
 *
 * WHAT HAPPENS (applied by the RoboValley app; this file only sends the list):
 *   active plugin    its missing fields are created in the portal (source "Added by plugin"); never a duplicate: a link code or name an
 *                    admin's field already has is skipped and logged
 *   deactivated      its fields are hidden from members; every contribution keeps its field (Moderators and Admins still see it)
 *   activated again  they come back
 *   deleted          (uninstalled) its fields are archived, never deleted; installed again, they come back
 *   a new version    may add fields; existing ones are never deleted or overwritten (an admin's names and statuses stay)
 * An administrator can also switch a plugin off (or uninstall it) on the portal's Plugins page: that is the administrator's choice, and
 * nothing this website sends switches it back on ("activated again" and "installed again" then keep its fields off).
 * A plugin can NEVER publish, approve, reject or edit a contribution, change a role or skip moderation: the app's sync endpoint only
 * manages the plugin registry and the plugins' own fields.
 *
 * SENDING: the full list goes to <app>/api/plugins/sync whenever it changes (checked on admin page loads; one request, 5 seconds at
 * most), signed with the shared secret RV_CONTRIBUTION_SYNC_SECRET (wp-config.php; the same value as RV_PLUGIN_SYNC_SECRET in the
 * app): header X-RV-Signature: t=<unix time>,v1=<hex HMAC-SHA256 of "<t>.<body>">. The secret is never stored in the database or
 * printed. <app> is the app address the website uses, or RV_CONTRIBUTION_SYNC_URL when the WordPress server reaches the app at
 * another address. Settings > Contribution workflow shows the last result and has "Sync now".
 */

if ( ! defined( 'ABSPATH' ) ) {
	exit;
}

const RV_CONTRIB_PLUGIN_SYNC  = 'rv_contrib_plugin_sync';   // the last sync: hash, ok, time, result or error
const RV_CONTRIB_PLUGIN_FILES = 'rv_contrib_plugin_files';  // plugin file (basename) => key, to notice a deleted plugin
const RV_CONTRIB_UNINSTALLED  = 'rv_contrib_uninstalled';   // keys of deleted plugins, sent with the next sync

/** The registrations of this request: key => args. */
function &rv_contrib_plugin_registry() {
	static $registry = array();
	return $registry;
}

/**
 * Registers (or replaces) one plugin's fields for this request. Call it on the rv_contribution_register_plugins action.
 *
 * @param string $plugin_key Lower-case letters, digits, - and _ (up to 60 characters).
 * @param array  $args       name, version, description, file (__FILE__), fields: list of { sector, slug?, name, description? }.
 * @return bool  False when the key is not valid (nothing is registered).
 */
function rv_contribution_register_fields( $plugin_key, $args ) {
	$plugin_key = is_string( $plugin_key ) ? trim( $plugin_key ) : '';
	if ( ! preg_match( '/^[a-z0-9]+([_-][a-z0-9]+)*$/', $plugin_key ) || strlen( $plugin_key ) > 60 || ! is_array( $args ) ) {
		return false;
	}
	$registry                = &rv_contrib_plugin_registry();
	$registry[ $plugin_key ] = $args;
	return true;
}

/** Lets other plugins register: the action runs once per request, on init (late, after the plugins' own setup). */
add_action(
	'init',
	function () {
		do_action( 'rv_contribution_register_plugins' );
	},
	20
);

/** One text value as the app accepts it: no control characters, collapsed spaces, at most $max characters. */
function rv_contrib_plain( $v, $max ) {
	$v = is_scalar( $v ) ? (string) $v : '';
	$v = trim( preg_replace( '/\s+/u', ' ', preg_replace( '/[\x00-\x1F\x7F]/u', ' ', $v ) ) );
	return function_exists( 'mb_substr' ) ? mb_substr( $v, 0, $max ) : substr( $v, 0, $max );
}

/**
 * The list the app receives: every registered plugin (function and filter), cleaned and in a fixed order, so the same registrations
 * always give the same hash. Also remembers which plugin file belongs to which key (to notice a deleted plugin).
 */
function rv_contrib_plugin_snapshot() {
	$all   = apply_filters( 'rv_contribution_plugin_fields', rv_contrib_plugin_registry() );
	$out   = array();
	$files = array();
	foreach ( is_array( $all ) ? $all : array() as $key => $args ) {
		if ( ! is_string( $key ) || ! preg_match( '/^[a-z0-9]+([_-][a-z0-9]+)*$/', $key ) || strlen( $key ) > 60 || ! is_array( $args ) ) {
			continue;
		}
		$fields = array();
		foreach ( isset( $args['fields'] ) && is_array( $args['fields'] ) ? array_slice( $args['fields'], 0, 100 ) : array() as $f ) {
			if ( ! is_array( $f ) ) {
				continue;
			}
			$field = array(
				'sector' => rv_contrib_plain( isset( $f['sector'] ) ? $f['sector'] : '', 60 ),
				'name'   => rv_contrib_plain( isset( $f['name'] ) ? $f['name'] : '', 80 ),
			);
			if ( ! empty( $f['slug'] ) ) {
				$field['slug'] = rv_contrib_plain( $f['slug'], 60 );
			}
			if ( ! empty( $f['description'] ) ) {
				$field['description'] = rv_contrib_plain( $f['description'], 500 );
			}
			$fields[] = $field;
		}
		usort(
			$fields,
			function ( $a, $b ) {
				return strcmp( $a['sector'] . '/' . ( isset( $a['slug'] ) ? $a['slug'] : $a['name'] ), $b['sector'] . '/' . ( isset( $b['slug'] ) ? $b['slug'] : $b['name'] ) );
			}
		);
		$out[] = array(
			'key'         => $key,
			'name'        => rv_contrib_plain( isset( $args['name'] ) ? $args['name'] : $key, 100 ),
			'version'     => rv_contrib_plain( isset( $args['version'] ) ? $args['version'] : '', 30 ),
			'description' => rv_contrib_plain( isset( $args['description'] ) ? $args['description'] : '', 500 ),
			'fields'      => $fields,
		);
		if ( ! empty( $args['file'] ) && is_string( $args['file'] ) ) {
			$files[ plugin_basename( $args['file'] ) ] = $key;
		}
	}
	usort(
		$out,
		function ( $a, $b ) {
			return strcmp( $a['key'], $b['key'] );
		}
	);
	$known = get_option( RV_CONTRIB_PLUGIN_FILES, array() );
	$known = is_array( $known ) ? $known : array();
	if ( $files && array_diff_assoc( $files, $known ) ) {
		update_option( RV_CONTRIB_PLUGIN_FILES, array_merge( $known, $files ), false ); // remembered, also after the plugin is deactivated
	}
	return $out;
}

/**
 * The app address the WordPress SERVER uses for the sync: RV_CONTRIBUTION_SYNC_URL in wp-config.php when the server reaches the app at
 * another address than visitors do (an internal address, or a container), otherwise the app address the website already uses.
 */
function rv_contrib_sync_url() {
	if ( defined( 'RV_CONTRIBUTION_SYNC_URL' ) ) {
		$u = rtrim( trim( (string) RV_CONTRIBUTION_SYNC_URL ), '/' );
		return preg_match( '#^https?://[A-Za-z0-9.\-]+(:[0-9]{1,5})?(/[A-Za-z0-9._~\-/]*)?$#', $u ) ? $u : '';
	}
	return rv_contrib_app_url();
}

/** The shared secret (wp-config.php only; never stored or printed), or '' when missing or too short. */
function rv_contrib_sync_secret() {
	$s = defined( 'RV_CONTRIBUTION_SYNC_SECRET' ) ? (string) RV_CONTRIBUTION_SYNC_SECRET : '';
	return strlen( $s ) >= 32 ? $s : '';
}

/**
 * Sends the list to the app when it changed since the last good sync (or always with $force). A failed attempt is retried after
 * 10 minutes at the earliest, so a page load never waits on an app that is down. Returns the stored state.
 */
function rv_contrib_plugin_sync( $force = false ) {
	$payload = array(
		'plugins'     => rv_contrib_plugin_snapshot(),
		'uninstalled' => array_values( array_filter( (array) get_option( RV_CONTRIB_UNINSTALLED, array() ), 'is_string' ) ),
	);
	$body  = wp_json_encode( $payload );
	$hash  = hash( 'sha256', (string) $body );
	$state = get_option( RV_CONTRIB_PLUGIN_SYNC, array() );
	$state = is_array( $state ) ? $state : array();
	if ( ! $force && isset( $state['hash'] ) && $state['hash'] === $hash && ( ! empty( $state['ok'] ) || time() - (int) ( isset( $state['at'] ) ? $state['at'] : 0 ) < 600 ) ) {
		return $state;
	}
	$app    = rv_contrib_sync_url();
	$secret = rv_contrib_sync_secret();
	$new    = array( 'hash' => $hash, 'at' => time(), 'plugins' => count( $payload['plugins'] ) );
	if ( '' === $app || '' === $secret ) {
		$new['ok']    = false;
		$new['error'] = '' === $app ? 'The RoboValley app address is not set.' : 'RV_CONTRIBUTION_SYNC_SECRET (at least 32 characters) is not set in wp-config.php.';
	} else {
		$t        = time();
		$response = wp_remote_post(
			$app . '/api/plugins/sync',
			array(
				'timeout'     => 5,
				'redirection' => 0,
				'headers'     => array(
					'Content-Type'   => 'application/json',
					'X-RV-Signature' => 't=' . $t . ',v1=' . hash_hmac( 'sha256', $t . '.' . $body, $secret ),
				),
				'body'        => $body,
			)
		);
		$code = is_wp_error( $response ) ? 0 : (int) wp_remote_retrieve_response_code( $response );
		$data = is_wp_error( $response ) ? null : json_decode( (string) wp_remote_retrieve_body( $response ), true );
		$new['ok'] = 200 === $code && is_array( $data ) && ! empty( $data['success'] );
		if ( $new['ok'] ) {
			$new['result'] = array_intersect_key( $data, array_flip( array( 'installed', 'updated', 'enabled', 'disabled', 'uninstalled', 'created', 'skipped', 'restored' ) ) );
			delete_option( RV_CONTRIB_UNINSTALLED ); // sent and applied
		} else {
			$new['error'] = is_wp_error( $response ) ? 'The app did not answer.' : ( is_array( $data ) && ! empty( $data['message'] ) ? rv_contrib_plain( $data['message'], 200 ) : 'The app answered ' . $code . '.' );
		}
	}
	update_option( RV_CONTRIB_PLUGIN_SYNC, $new, false );
	return $new;
}

/* Checked on admin page loads only (never on a visitor's page): a request to the app only when the list changed. */
add_action(
	'admin_init',
	function () {
		if ( wp_doing_ajax() ) {
			return;
		}
		rv_contrib_plugin_sync();
	}
);

/* A plugin activated or deactivated: the next admin page load sends the new list (this request still has the old one loaded). */
function rv_contrib_plugin_sync_later() {
	$state = get_option( RV_CONTRIB_PLUGIN_SYNC, array() );
	if ( is_array( $state ) && isset( $state['hash'] ) ) {
		$state['hash'] = '';
		update_option( RV_CONTRIB_PLUGIN_SYNC, $state, false );
	}
}
add_action( 'activated_plugin', 'rv_contrib_plugin_sync_later' );
add_action( 'deactivated_plugin', 'rv_contrib_plugin_sync_later' );

/* A plugin deleted (uninstalled): when it had registered fields, its key goes with the next sync, and its fields are archived. */
add_action(
	'deleted_plugin',
	function ( $plugin_file, $deleted ) {
		if ( ! $deleted ) {
			return;
		}
		$files = get_option( RV_CONTRIB_PLUGIN_FILES, array() );
		$key   = is_array( $files ) && isset( $files[ $plugin_file ] ) ? $files[ $plugin_file ] : '';
		if ( '' === $key ) {
			return;
		}
		$queue = (array) get_option( RV_CONTRIB_UNINSTALLED, array() );
		if ( ! in_array( $key, $queue, true ) ) {
			$queue[] = $key;
			update_option( RV_CONTRIB_UNINSTALLED, $queue, false );
		}
		unset( $files[ $plugin_file ] );
		update_option( RV_CONTRIB_PLUGIN_FILES, $files, false );
		rv_contrib_plugin_sync_later();
	},
	10,
	2
);

/* "Sync now" on the settings page (administrators, with a nonce). */
add_action(
	'admin_post_rv_contrib_sync_now',
	function () {
		if ( ! current_user_can( 'manage_options' ) ) {
			wp_die( esc_html__( 'You do not have access to this.', 'robovalley-contribution' ), 403 );
		}
		check_admin_referer( 'rv_contrib_sync_now' );
		rv_contrib_plugin_sync( true );
		wp_safe_redirect( admin_url( 'options-general.php?page=rv-contribution-workflow' ) );
		exit;
	}
);

/** The settings page's section: the registered plugins and the last sync (no secret is ever shown). */
function rv_contrib_plugin_fields_settings_html() {
	$list  = rv_contrib_plugin_snapshot();
	$state = get_option( RV_CONTRIB_PLUGIN_SYNC, array() );
	$state = is_array( $state ) ? $state : array();
	$html  = '<h2>' . esc_html__( 'Fields added by other plugins', 'robovalley-contribution' ) . '</h2>';
	$html .= '<p>' . esc_html__( 'Plugins that register fields with rv_contribution_register_fields() are sent to the RoboValley portal, where an administrator sees them on the Plugins page. Deactivating a plugin hides its fields from members; deleting it archives them. Contributions always keep their fields. An administrator can also switch a plugin off on the portal\'s Plugins page; this website never switches it back on.', 'robovalley-contribution' ) . '</p>';
	if ( ! $list ) {
		$html .= '<p><em>' . esc_html__( 'No plugin registers fields right now.', 'robovalley-contribution' ) . '</em></p>';
	} else {
		$html .= '<ul>';
		foreach ( $list as $p ) {
			$html .= '<li><strong>' . esc_html( $p['name'] ) . '</strong> ' . esc_html( $p['version'] ) . ' (' . esc_html( $p['key'] ) . '): ' . esc_html( sprintf( _n( '%d field', '%d fields', count( $p['fields'] ), 'robovalley-contribution' ), count( $p['fields'] ) ) ) . '</li>';
		}
		$html .= '</ul>';
	}
	if ( isset( $state['at'] ) ) {
		$when  = wp_date( get_option( 'date_format' ) . ' ' . get_option( 'time_format' ), (int) $state['at'] );
		$html .= '<p>' . esc_html__( 'Last sync:', 'robovalley-contribution' ) . ' ' . esc_html( $when ) . ' &middot; ' . ( ! empty( $state['ok'] ) ? esc_html__( 'done', 'robovalley-contribution' ) : esc_html( isset( $state['error'] ) ? $state['error'] : '' ) ) . '</p>';
	}
	$html .= '<p><a class="button" href="' . esc_url( wp_nonce_url( admin_url( 'admin-post.php?action=rv_contrib_sync_now' ), 'rv_contrib_sync_now' ) ) . '">' . esc_html__( 'Sync now', 'robovalley-contribution' ) . '</a></p>';
	return $html;
}
