/* RoboValley Contribution (v2): the owner's form, wired to the app API. Talks ONLY to window.RoboValleyApi.base with the visitor's own
   sign-in (credentials: include). Stores nothing in the browser. The app checks everything again, saves submissions as pending,
   checks duplicates and handles the review. */
( function () {
	'use strict';
	var root = document.getElementById( 'rv-c2' );
	if ( ! root || root.getAttribute( 'data-ready' ) ) {
		return;
	}
	root.setAttribute( 'data-ready', '1' );
	var api = String( ( window.RoboValleyApi && window.RoboValleyApi.base ) || '' ).replace( /\/+$/, '' );
	function $( s ) { return root.querySelector( s ); }
	var form = $( '#contribute' ), details = $( '#category-details' ), historyList = $( '#history' ), message = $( '#message' );
	var guest = $( '#guest' ), memberArea = $( '#member-area' ), sectorBox = $( '#sector-choices' ), photoBox = $( '#photos' ), photoFile = $( '#photo-file' );
	// 0.1.7: the sector picker, and the "Sector · <name>" line shown when the page was opened from a sector's "Contribute to this sector"
	var sectorField = $( '#sector-field' ), sectorPicker = $( '#sector-picker' ), sectorFixed = $( '#sector-fixed' ), sectorToggle = $( '#sector-toggle' );
	var sectorPanel = $( '#sector-panel' ), sectorSearch = $( '#sector-search' ), sectorChips = $( '#sector-chips' ), sectorStatus = $( '#sector-status' ), sectorNone = $( '#sector-none' );
	var choices = Array.prototype.slice.call( root.querySelectorAll( '#choices input' ) );
	// The limits: the owner's form is stricter for title and description (120 and 1,200); the server's minimums are 5 and 10.
	var L = { titleMin: 5, titleMax: 120, descMin: 10, descMax: 1200, folded: 2000, sectorsMax: 20, photosMax: 3, photoBytes: 4 * 1024 * 1024, altMax: 200, maxLinks: 5 };
	// 0.1.10 (P1): "What would you like to share?" - Describe a problem / Share an idea / Share a video or resource, sent as problem /
	// improve / resource with typeChosen: true (the app's migration 023 remembers that the member chose it). Forms before 0.1.10 had no
	// type question and sent 'resource' for everything; the app shows those as "Type: not asked (older form)".
	var typeBoxes = Array.prototype.slice.call( root.querySelectorAll( '#type-choices input[name="type"]' ) ), typeOlder = $( '#type-older' );
	var me = null, draftId = null, busy = false, photos = [];
	var uploading = -1; // 0.1.20: the photo being uploaded (its index), so the app's answer about a description lands at that photo
	var removedPhotos = [], wantSectors = null; // 0.1.5 Edit: saved photos the member removed; the saved sectors to tick once the list is loaded
	var openedFromSector = false; // 0.1.19: the page was opened from a sector page's link and that sector is chosen (sent as the origin)
	var signOutHere = root.getAttribute( 'data-sign-out' ) !== 'no'; // 0.1.6: the Contribute page has no Sign Out (the header menu has it)
	// 0.1.11 (P3): "Which robot is it about?" for each chosen sector that has robot types (the administrators' lists in the app's Sector
	// forms, sent with the sector list). Optional, "Not sure" by default. From a robot card (?sector=<slug>&robot=<slug>) that robot is
	// fixed text while its sector is chosen. The app stores the answers privately (migration 025); forms before 0.1.11 never send them.
	var robotField = $( '#robot-field' ), robotChoices = $( '#robot-choices' ), robotFixedLine = $( '#robot-fixed' );
	var robotsBySector = {}, sectorNames = {}, savedRobots = {}, pageRobot = null, editRobot = null;

	/* ---------- talking to the app ---------- */
	function call( method, path, body, isForm ) {
		var opts = { method: method, credentials: 'include', cache: 'no-store' };
		if ( body !== undefined ) {
			if ( isForm ) {
				opts.body = body;
			} else {
				opts.headers = { 'Content-Type': 'application/json' };
				opts.body = JSON.stringify( body );
			}
		}
		return fetch( api + path, opts ).then( function ( r ) {
			return r.json().catch( function () { return null; } ).then( function ( b ) {
				return { status: r.status, ok: r.ok && !! b && b.success !== false, body: b || {} };
			} );
		}, function () {
			return { status: 0, ok: false, body: { message: 'We could not reach RoboValley. Please check your connection and try again.' } };
		} );
	}
	function say( text ) {
		message.textContent = text;
		message.hidden = ! text;
	}

	/* ---------- signed in or not ---------- */
	function showGuest() {
		me = null;
		guest.hidden = false;
		memberArea.hidden = true;
	}
	/* An administrator or moderator never sees this panel: until the app says who is signed in nothing of it shows (rv-c2-checking,
	   also on the page's own heading), and a reviewer is then sent on, through the TOP window, to the app's /contribute, which opens
	   Moderation on the same sector (and field). The note below is only the last-resort fallback, with "Go to Moderation". */
	function reveal() {
		root.classList.remove( 'rv-c2-checking', 'rv-c2-leaving' );
		document.body.classList.remove( 'rv-c2-checking', 'rv-c2-leaving' );
	}
	var leaving = false; // the browser started to leave this page (beforeunload fires when a navigation starts)
	window.addEventListener( 'beforeunload', function () {
		leaving = true;
	} );
	function routeReviewer() {
		var q = new URLSearchParams( location.search ), out = new URLSearchParams(), to;
		[ 'sector', 'field', 'kind', 'source', 'resource_path', 'resource_url', 'return_to' ].forEach( function ( k ) {
			if ( q.get( k ) ) {
				out.set( k, q.get( k ) );
			}
		} );
		out.set( 'form', location.origin + location.pathname );
		to = api + '/contribute?' + out.toString();
		// on the way out: nothing of this page shows any more, not even after the stylesheet's 5-second safety reveal (a slow answer
		// from the app is not a failure); only the fallback below, if the browser stays, shows the note
		root.classList.add( 'rv-c2-leaving' );
		document.body.classList.add( 'rv-c2-leaving' );
		try {
			window.top.location.replace( to );
		} catch ( e ) { // inside a frame of another site: ask the page around it, then go in the frame
			try {
				window.parent.postMessage( { type: 'rv-contribute-redirect', url: to }, '*' );
			} catch ( e2 ) { /* nothing more to try */ }
			location.replace( to );
		}
		setTimeout( function () { // still here: the browser did not leave the page, so the note (with Go to Moderation) after all
			if ( leaving ) {
				return; // it IS leaving (the next page is only slow to answer): nothing of this page shows
			}
			showReviewer();
			reveal();
		}, 3000 );
	}
	/* Administrators and moderators review contributions and cannot send one (the app refuses with 403): the fallback note */
	function showReviewer() {
		me = null;
		guest.hidden = true;
		memberArea.hidden = true;
		var note = document.createElement( 'p' ), link = document.createElement( 'a' ), out = document.createElement( 'button' );
		note.className = 'notice';
		note.id = 'rv-c2-reviewer';
		note.setAttribute( 'role', 'status' );
		note.appendChild( document.createTextNode( 'You are signed in to RoboValley as an administrator or moderator. Reviewers do not send contributions: sign in with a member account to contribute, or review contributions in ' ) );
		link.href = api + '/admin/moderation';
		link.textContent = 'Moderation';
		note.appendChild( link );
		note.appendChild( document.createTextNode( '. ' ) );
		var go = document.createElement( 'a' ); // 0.1.17: one clear way on
		go.href = api + '/admin/moderation';
		go.className = 'rv-c2-go';
		go.id = 'rv-c2-go-moderation';
		go.textContent = 'Go to Moderation';
		note.appendChild( go );
		note.appendChild( document.createTextNode( ' ' ) );
		if ( ! signOutHere ) {
			guest.parentNode.insertBefore( note, guest );
			return;
		}
		out.type = 'button';
		out.textContent = 'Sign Out';
		out.addEventListener( 'click', function () {
			call( 'POST', '/api/auth/logout' ).then( function () {
				note.parentNode.removeChild( note );
				showGuest();
				$( '#sign-in' ).focus();
			} );
		} );
		note.appendChild( out );
		guest.parentNode.insertBefore( note, guest );
	}
	function showMember( profile ) {
		me = profile;
		guest.hidden = true;
		memberArea.hidden = false;
		$( '#member-name' ).textContent = profile.firstName || 'Member';
		$( '#stakeholder' ).textContent = profile.stakeholder || ( profile.role === 'admin' ? 'Administrator' : 'Not set in your profile' );
		loadSectors();
		renderHistory();
	}
	/* After signing in, come back to this page, keeping ?sector= only when the app would accept it (else the app sends people home) */
	function back() {
		var page = location.origin + location.pathname, m = /[?&]sector=([a-z0-9,-]{1,700})(?:&|$)/.exec( location.search ), s, robot = urlRobot();
		if ( ! m ) {
			return page;
		}
		s = m[ 1 ].split( ',' );
		if ( ! ( s.length <= 20 && s.every( function ( x, i ) { return x.length <= 60 && /^[a-z0-9]+(-[a-z0-9]+)*$/.test( x ) && s.indexOf( x ) === i; } ) ) ) {
			return page;
		}
		return page + '?sector=' + m[ 1 ] + ( robot && s.length === 1 ? '&robot=' + robot : '' ); // 0.1.11: a robot card's link keeps its robot
	}
	function urlRobot() {
		var m = /[?&]robot=([a-z0-9-]{1,60})(?:&|$)/.exec( location.search );
		return m && /^[a-z0-9]+(-[a-z0-9]+)*$/.test( m[ 1 ] ) ? m[ 1 ] : '';
	}
	$( '#sign-in' ).addEventListener( 'click', function () { location.href = api + '/login?returnTo=' + encodeURIComponent( back() ); } );
	$( '#sign-up' ).addEventListener( 'click', function () { location.href = api + '/join?returnTo=' + encodeURIComponent( back() ); } );
	if ( $( '#sign-out' ) ) { // not on the Contribute page (0.1.6)
		$( '#sign-out' ).addEventListener( 'click', function () {
			call( 'POST', '/api/auth/logout' ).then( function () {
				resetContribution();
				say( '' );
				showGuest();
				$( '#sign-in' ).focus();
			} );
		} );
	}

	/* ---------- sectors (from the app) ---------- */
	/* 0.1.15: a list that could not be loaded says WHY, so the message alone shows the cause (before, every failure gave the same
	   sentence). The app answers 503 NOT_SET_UP when its database lacks the sector tables (the database updates must be applied;
	   reloading cannot help) and 429 when too many requests came from this network (it says for how long); anything else is shown
	   with its error code and HTTP status. No answer at all (status 0) means the connection failed or the browser blocked the answer. */
	function sectorsProblem( r ) {
		var code = r.body && /^[A-Z][A-Z_]{1,39}$/.test( String( r.body.error ) ) ? String( r.body.error ) : '', wait;
		if ( r.status === 0 ) {
			return 'Sectors could not be loaded: RoboValley did not answer (the connection failed or the answer was blocked). Please check your connection and reload the page.';
		}
		if ( r.status === 429 ) {
			wait = Math.max( 1, Math.min( 3600, Math.round( Number( r.body.retryAfter ) ) || 60 ) );
			return 'Sectors could not be loaded: too many requests from your network right now. Please reload the page in ' + wait + ( 1 === wait ? ' second.' : ' seconds.' );
		}
		if ( r.status === 503 && 'NOT_SET_UP' === code ) {
			return 'Sectors could not be loaded: RoboValley\'s database is missing an update (NOT_SET_UP). Reloading will not help; please tell the RoboValley team.';
		}
		return 'Sectors could not be loaded: RoboValley answered with an error (' + ( code ? code + ', ' : '' ) + 'HTTP ' + r.status + '). Please reload the page; if it keeps happening, please tell the RoboValley team.';
	}
	var sectorsLoading = false; // 0.1.18: the list is on its way (its own problem message says so)
	function recheckSectors() { // 0.1.18: a Sectors message shown while the list was loading now says what is true
		if ( errs && errs.has( 'sectors' ) ) {
			errs.check( 'sectors' );
		}
	}
	function loadSectors() {
		if ( sectorBox.getAttribute( 'data-loaded' ) ) {
			return;
		}
		sectorsLoading = true;
		call( 'GET', '/api/contributions/sectors' ).then( function ( r ) {
			var list = r.ok && Array.isArray( r.body.sectors ) ? r.body.sectors : [];
			sectorsLoading = false;
			sectorBox.textContent = '';
			if ( ! list.length ) { // an answer with no sectors is not the same as no answer; a failed answer says why (0.1.15)
				sectorStatus.textContent = r.ok ? 'No sectors are set up yet. Please try again later.' : sectorsProblem( r );
				sectorStatus.hidden = false;
				sectorToggle.disabled = true;
				recheckSectors();
				return;
			}
			sectorBox.setAttribute( 'data-loaded', '1' );
			sectorStatus.hidden = true;
			sectorToggle.disabled = false;
			list.forEach( function ( sec ) {
				var label = document.createElement( 'label' ), input = document.createElement( 'input' );
				input.type = 'checkbox';
				input.name = 'sector';
				input.value = sec.slug;
				input.setAttribute( 'data-name', sec.name );
				robotsBySector[ sec.slug ] = Array.isArray( sec.robots ) ? sec.robots : []; // 0.1.11: the robot types that are on
				sectorNames[ sec.slug ] = sec.name;
				input.addEventListener( 'change', sectorsChanged );
				label.appendChild( input );
				label.appendChild( document.createTextNode( sec.name ) );
				sectorBox.appendChild( label );
			} );
			preselectSectors();
			if ( wantSectors ) {
				tickSectors( wantSectors );
			}
			sectorsChanged();
			recheckSectors();
		} );
	}
	/* The picker: a button opens a searchable list; the chosen sectors show as chips with a remove button; at 20 the rest are disabled */
	function openPanel( open ) {
		sectorPanel.hidden = ! open;
		sectorToggle.setAttribute( 'aria-expanded', open ? 'true' : 'false' );
		if ( open ) {
			sectorSearch.focus();
		}
	}
	function showPicker() {
		sectorFixed.hidden = true; // the old fixed-text line (0.1.8 to 0.1.17) stays in the markup, always hidden since 0.1.19
		sectorPicker.hidden = false;
	}
	function sectorBoxes() {
		return Array.prototype.slice.call( sectorBox.querySelectorAll( 'input[name="sector"]' ) );
	}
	function sectorsChanged() {
		var boxes = sectorBoxes(), on = boxes.filter( function ( b ) { return b.checked; } );
		sectorChips.textContent = '';
		on.forEach( function ( b ) {
			var chip = document.createElement( 'span' ), x = document.createElement( 'button' ), name = b.getAttribute( 'data-name' ) || b.value;
			chip.className = 'chip';
			chip.appendChild( document.createTextNode( name ) );
			x.type = 'button';
			x.className = 'chip-x';
			x.textContent = '×';
			x.setAttribute( 'aria-label', 'Remove ' + name );
			x.addEventListener( 'click', function () {
				b.checked = false;
				sectorsChanged();
				sectorToggle.focus();
			} );
			chip.appendChild( x );
			sectorChips.appendChild( chip );
		} );
		sectorToggle.textContent = on.length ? on.length + ( on.length === 1 ? ' sector chosen' : ' sectors chosen' ) : 'Choose sectors';
		boxes.forEach( function ( b ) { b.disabled = ! b.checked && on.length >= L.sectorsMax; } );
		sectorSearch.setCustomValidity( '' );
		renderRobots();
	}
	/* ---------- 0.1.11: the robot for each chosen sector ---------- */
	function fixedRobot() {
		return draftId !== null ? editRobot : pageRobot; // Edit looks the way the item was started; a new one the way the page was opened
	}
	function renderRobots() {
		var keep = {}, shown = 0, fixed = fixedRobot();
		Array.prototype.forEach.call( robotChoices.querySelectorAll( 'select' ), function ( s ) { keep[ s.getAttribute( 'data-sector' ) ] = s.value; } );
		robotChoices.textContent = '';
		robotFixedLine.hidden = true;
		selectedSectors().forEach( function ( slug ) {
			var list = ( robotsBySector[ slug ] || [] ).slice(), saved = savedRobots[ slug ], label, sel, want;
			if ( fixed && fixed.sector === slug ) {
				$( '#robot-fixed-name' ).textContent = fixed.name;
				robotFixedLine.hidden = false;
				shown++;
				return;
			}
			if ( saved && ! list.some( function ( r ) { return r.slug === saved.slug; } ) ) {
				list.push( { slug: saved.slug, name: saved.name + ' (no longer offered)' } ); // switched off after it was chosen: it stays chosen
			}
			if ( ! list.length ) {
				return; // this sector has no robot types: nothing to ask
			}
			label = document.createElement( 'label' );
			sel = document.createElement( 'select' );
			sel.name = 'robot';
			sel.setAttribute( 'data-sector', slug );
			[ { slug: '', name: 'Not sure' } ].concat( list ).forEach( function ( r ) {
				var o = document.createElement( 'option' );
				o.value = r.slug;
				o.textContent = r.name;
				sel.appendChild( o );
			} );
			want = Object.prototype.hasOwnProperty.call( keep, slug ) ? keep[ slug ] : ( saved ? saved.slug : '' );
			sel.value = list.some( function ( r ) { return r.slug === want; } ) ? want : '';
			sel.addEventListener( 'change', function () { sel.setCustomValidity( '' ); } );
			label.appendChild( document.createTextNode( sectorNames[ slug ] || slug ) );
			label.appendChild( sel );
			robotChoices.appendChild( label );
			shown++;
		} );
		robotField.hidden = shown === 0;
	}
	/** { "<sector>": "<robot>" | "" } for every chosen sector ("" = Not sure, or the sector has no robot types). */
	function robotAnswers() {
		var out = {}, fixed = fixedRobot();
		selectedSectors().forEach( function ( slug ) {
			var s = robotChoices.querySelector( 'select[data-sector="' + slug + '"]' );
			out[ slug ] = fixed && fixed.sector === slug ? fixed.slug : ( s ? s.value : '' );
		} );
		return out;
	}
	function filterSectors() {
		var t = sectorSearch.value.trim().toLowerCase(), shown = 0;
		Array.prototype.forEach.call( sectorBox.querySelectorAll( 'label' ), function ( l ) {
			var hit = ! t || l.textContent.toLowerCase().indexOf( t ) >= 0;
			l.hidden = ! hit;
			shown += hit ? 1 : 0;
		} );
		sectorNone.hidden = shown > 0;
		sectorSearch.setCustomValidity( '' );
	}
	sectorToggle.addEventListener( 'click', function () { openPanel( sectorPanel.hidden ); } );
	sectorSearch.addEventListener( 'input', filterSectors );
	sectorSearch.addEventListener( 'keydown', function ( e ) {
		if ( e.key === 'Enter' ) {
			e.preventDefault(); // Enter in the search box never sends the form
		} else if ( e.key === 'Escape' ) {
			openPanel( false );
			sectorToggle.focus();
		}
	} );
	document.addEventListener( 'click', function ( e ) {
		if ( ! sectorPanel.hidden && document.contains( e.target ) && ! sectorField.contains( e.target ) ) { // a click outside closes the list (a removed chip is not outside)
			openPanel( false );
		}
	} );
	function sectorInvalid( text ) {
		openPanel( true );
		return invalid( sectorSearch, text );
	}
	/* "Contribute to this sector" links add ?sector=slug: tick only sectors that really exist in the app's list (the app checks them
	   again when the contribution is saved). 0.1.19: the ticked sector shows as a chip in the normal list, which stays open for more
	   (at least one, up to 20, searchable), so ONLY the originating sector is chosen and the member can add others. (0.1.8 to 0.1.17
	   replaced the list with one read-only line; 0.1.18 is the header PR's number.) A robot card's robot counts only while its sector is chosen. A value that matches no sector leaves the list with nothing chosen.
	   The app is told where the contribution was started (fromSectorPage, unchanged): it records that once, when the contribution is
	   created, and never changes it.
	   0.1.16: a sector in the link that is not open (archived, switched off, or unknown) is said plainly (sectorGone). */
	function preselectSectors() {
		var m = /[?&]sector=([a-z0-9,-]{1,700})(?:&|$)/.exec( location.search ), ticked = [], missing = 0;
		openedFromSector = false;
		if ( m ) {
			m[ 1 ].split( ',' ).slice( 0, 20 ).forEach( function ( slug ) {
				var found = false;
				sectorBoxes().forEach( function ( b ) {
					if ( b.value === slug ) {
						found = true;
						if ( ! b.checked ) {
							b.checked = true;
							ticked.push( b );
						}
					}
				} );
				missing += found ? 0 : 1;
			} );
		}
		sectorGone( missing > 0, ticked.length > 0 );
		pageRobot = null;
		showPicker();
		if ( ! ticked.length ) {
			return;
		}
		openedFromSector = true;
		// 0.1.11: a robot card's link (?sector=<one sector>&robot=<slug>) fixes that robot too, if it really is one of that sector's
		// robot types that are on. Anything else leaves the normal question.
		var want = urlRobot(), list = ticked.length === 1 ? robotsBySector[ ticked[ 0 ].value ] || [] : [];
		list.forEach( function ( r ) {
			if ( r.slug === want ) {
				pageRobot = { sector: ticked[ 0 ].value, slug: r.slug, name: r.name };
			}
		} );
	}
	/* 0.1.16: the link ("Contribute to this sector", or one kept through sign-in) named a sector the app does not offer any more
	   (archived, switched off, or never a sector). One short line says so above the sector question, instead of an unexplained
	   empty list. It repeats nothing from the link. Created here, so the page's markup is the same as before. */
	function sectorGone( show, someChosen ) {
		var note = $( '#sector-gone' );
		if ( ! note && ! show ) {
			return;
		}
		if ( ! note ) {
			note = document.createElement( 'p' );
			note.className = 'notice';
			note.id = 'sector-gone';
			note.setAttribute( 'role', 'status' );
			sectorField.insertBefore( note, sectorFixed );
		}
		note.textContent = someChosen
			? 'One of the sectors in the link you followed is not open for contributions right now, so it is not included.'
			: 'The sector in the link you followed is not open for contributions right now, so none is chosen. Please choose a sector below.';
		note.hidden = ! show;
	}

	/* ---------- My Contributions (from the app) ---------- */
	function renderHistory() {
		call( 'GET', '/api/contributions/mine' ).then( function ( r ) {
			historyList.textContent = '';
			var items = r.ok && Array.isArray( r.body.items ) ? r.body.items : [];
			$( '#empty' ).hidden = items.length > 0;
			items.forEach( function ( item ) {
				var row = document.createElement( 'li' ), status = document.createElement( 'span' );
				status.className = 'status';
				status.textContent = item.statusLabel || item.status;
				var sectors = ( item.sectors || [] ).map( function ( s ) { return s.name; } ).join( ', ' );
				row.appendChild( document.createTextNode( item.title + ( sectors ? ' · ' + sectors : '' ) + ' · ' ) );
				row.appendChild( status );
				/* 0.1.5: an item a moderator sent back for changes can be edited in this same form, then sent again */
				if ( item.status === 'changes_requested' ) {
					var edit = document.createElement( 'button' );
					edit.type = 'button';
					edit.className = 'rv-c2-edit';
					edit.textContent = 'Edit';
					edit.setAttribute( 'aria-label', 'Edit: ' + item.title );
					edit.addEventListener( 'click', function () { startEdit( item.id ); } );
					row.appendChild( document.createTextNode( ' ' ) );
					row.appendChild( edit );
				}
				if ( item.note && ( item.status === 'rejected' || item.status === 'removed' || item.status === 'changes_requested' ) ) {
					var note = document.createElement( 'div' );
					note.className = 'hint';
					note.textContent = item.note;
					row.appendChild( note );
				}
				/* replies from a moderator, whatever the status (0.1.4) */
				( Array.isArray( item.replies ) ? item.replies : [] ).forEach( function ( reply ) {
					var line = document.createElement( 'div' );
					line.className = 'hint';
					line.textContent = 'Reply from RoboValley: ' + String( reply && reply.message || '' );
					row.appendChild( line );
				} );
				historyList.appendChild( row );
			} );
		} );
	}

	/* ---------- the categories, as in the owner's form ---------- */
	var panels = choices.map( function ( choice ) {
		var panel = root.querySelector( '#category-template' ).content.firstElementChild.cloneNode( true );
		var links = panel.querySelector( '.references' ), add = panel.querySelector( '.add' );
		panel.querySelector( 'legend' ).textContent = choice.value;
		details.appendChild( panel );
		function updateCount() {
			panel.querySelector( '.count' ).textContent = links.childElementCount + ' of ' + L.maxLinks + ' links';
			add.disabled = links.childElementCount >= L.maxLinks;
		}
		choice.addEventListener( 'change', function () {
			choices[ 0 ].setCustomValidity( '' );
			panel.hidden = panel.disabled = ! choice.checked;
		} );
		add.addEventListener( 'click', function () {
			if ( links.childElementCount >= L.maxLinks ) {
				return;
			}
			var row = root.querySelector( '#reference-template' ).content.firstElementChild.cloneNode( true );
			row.querySelector( '.remove' ).addEventListener( 'click', function () {
				row.remove();
				updateCount();
				add.focus();
			} );
			links.appendChild( row );
			updateCount();
			row.querySelector( 'select' ).focus();
		} );
		return { choice: choice, panel: panel, links: links, updateCount: updateCount };
	} );

	/* ---------- photos: up to 3, JPG or PNG decided from the bytes, 4 MB, a description each ---------- */
	function photoCount() {
		$( '#photo-count' ).textContent = photos.length + ' of ' + L.photosMax + ' photos';
		photoFile.disabled = photos.length >= L.photosMax;
	}
	function kindOf( bytes ) {
		if ( bytes.length >= 8 && bytes[ 0 ] === 0x89 && bytes[ 1 ] === 0x50 && bytes[ 2 ] === 0x4e && bytes[ 3 ] === 0x47 && bytes[ 4 ] === 0x0d && bytes[ 5 ] === 0x0a && bytes[ 6 ] === 0x1a && bytes[ 7 ] === 0x0a ) {
			return 'image/png';
		}
		return bytes.length >= 3 && bytes[ 0 ] === 0xff && bytes[ 1 ] === 0xd8 && bytes[ 2 ] === 0xff ? 'image/jpeg' : null;
	}
	var photoProblem = ''; // 0.1.18: the last chosen file's problem, shown at the Photos field
	function photoError( text ) {
		photoProblem = text;
		if ( errs ) {
			errs.check( 'photo' );
			return;
		}
		photoFile.setCustomValidity( text );
		photoFile.reportValidity();
	}
	photoFile.addEventListener( 'change', function () {
		var file = photoFile.files && photoFile.files[ 0 ];
		photoFile.setCustomValidity( '' );
		if ( ! file ) {
			return;
		}
		if ( photos.length >= L.photosMax ) {
			photoFile.value = '';
			return photoError( 'You can add up to 3 photos.' );
		}
		if ( file.size > L.photoBytes ) {
			photoFile.value = '';
			return photoError( 'Only JPG or PNG files are allowed (max 4 MB)' );
		}
		file.slice( 0, 16 ).arrayBuffer().then( function ( buf ) {
			if ( ! kindOf( new Uint8Array( buf ) ) ) {
				photoFile.value = '';
				return photoError( 'Only JPG or PNG files are allowed (max 4 MB)' );
			}
			photoProblem = '';
			if ( errs ) {
				errs.check( 'photo' );
			}
			var row = root.querySelector( '#photo-template' ).content.firstElementChild.cloneNode( true );
			var entry = { file: file, row: row, alt: row.querySelector( 'input' ), sent: false };
			row.querySelector( 'legend' ).textContent = 'Photo ' + ( photos.length + 1 ) + ' · ' + file.name;
			row.querySelector( '.remove' ).addEventListener( 'click', function () {
				photos.splice( photos.indexOf( entry ), 1 );
				row.remove();
				photoCount();
				photoFile.focus();
			} );
			photos.push( entry );
			photoBox.appendChild( row );
			photoFile.value = '';
			photoCount();
			entry.alt.focus();
		} );
	} );

	/* ---------- 0.1.18: every problem shown at its field, with a list at the top (public/cw/js/field-errors.js, window.RVFieldErrors) ---------- */
	var FE = window.RVFieldErrors || null;
	var REQ = FE ? FE.REQUIRED : 'This field is not completed yet';
	function selectedPanels() { return panels.filter( function ( p ) { return p.choice.checked; } ); }
	function v2Fields() {
		var title = form.elements.title, desc = form.elements.description, submit = form.querySelector( 'button[type=submit]' );
		var list = [
			{ key: 'type', label: 'What would you like to share?', control: typeBoxes[ 0 ], controls: function () { return typeBoxes; }, box: $( '#type-field' ),
				check: function () { return chosenType() ? '' : REQ; } },
			{ key: 'title', label: 'Feature title', control: title, check: function () {
				var v = title.value.trim();
				return ! v ? REQ : v.length < L.titleMin ? 'Title must be at least ' + L.titleMin + ' characters' : '';
			} },
			{ key: 'description', label: 'Brief description', control: desc, check: function () {
				var v = desc.value.trim(), sel = selectedPanels();
				if ( ! v ) { return REQ; }
				if ( v.length < L.descMin ) { return 'Description must be at least ' + L.descMin + ' characters'; }
				return sel.length && folded( sel ).length > L.folded ? 'Your description, remarks and links are too long together (' + L.folded + ' characters at most). Please shorten them.' : '';
			} },
			{ key: 'categories', label: 'Directory categories', control: choices[ 0 ], controls: function () { return choices; }, box: choices[ 0 ].closest( 'fieldset' ),
				check: function () { return selectedPanels().length ? '' : REQ; } },
		];
		var n = 0;
		selectedPanels().forEach( function ( p ) {
			Array.prototype.forEach.call( p.links.children, function ( row ) {
				var k = ++n, type = row.querySelector( 'select' ), url = row.querySelector( '[name=referenceUrl]' ), gist = row.querySelector( '[name=referenceGist]' );
				list.push( { key: 'link-' + k + '-type', label: p.choice.value + ', link ' + k + ': Link type', control: type, check: function () { return type.value ? '' : REQ; } } );
				list.push( { key: 'link-' + k + '-url', label: p.choice.value + ', link ' + k + ': URL', control: url, check: function () {
					var v = url.value.trim();
					return ! v ? REQ : /^https?:\/\/[^\s/$.?#][^\s]*$/i.test( v ) ? '' : 'Please enter a valid link (it starts with https:// or http://)';
				} } );
				list.push( { key: 'link-' + k + '-gist', label: p.choice.value + ', link ' + k + ': What does the link provide?', control: gist, check: function () { return gist.value.trim() ? '' : REQ; } } );
			} );
		} );
		list.push( { key: 'sectors', label: 'Sectors', control: sectorSearch, focus: sectorToggle, box: $( '#sector-field' ), check: function () {
			if ( ! sectorBox.getAttribute( 'data-loaded' ) ) {
				return sectorsLoading ? 'The list of sectors is still loading. Please wait a moment, then choose at least one.' : ( sectorStatus.textContent || 'Sectors could not be loaded. Please reload the page.' );
			}
			var sel = selectedSectors();
			return ! sel.length ? REQ : sel.length > L.sectorsMax ? 'Choose at most ' + L.sectorsMax + ' sectors' : '';
		} } );
		var robot = robotChoices.querySelector( 'select' );
		if ( robot && ! robotField.hidden ) { // optional ("Not sure" is an answer): only the server's word can make it a problem
			list.push( { key: 'robots', label: 'Which robot is it about?', control: robot, box: robotField } );
		}
		photos.forEach( function ( ph, i ) {
			list.push( { key: 'photo-' + ( i + 1 ) + '-alt', label: 'Photo ' + ( i + 1 ) + ': description', control: ph.alt, check: function () {
				return ph.alt.value.trim() ? '' : 'Please add alt text for each photo';
			} } );
		} );
		list.push( { key: 'photo', label: 'Photos', control: photoFile, check: function () { return photoProblem; } } );
		list.push( { key: 'form', label: 'Sending', control: submit, box: form.querySelector( '.actions' ) } ); // the server's other answers
		return list;
	}
	var errs = FE ? FE.createFieldErrors( form, { fields: v2Fields } ) : null;

	/* ---------- checking and sending ---------- */
	form.addEventListener( 'input', function () {
		Array.prototype.forEach.call( form.elements, function ( field ) {
			if ( field.validity && field.validity.customError ) {
				field.setCustomValidity( '' );
			}
		} );
	} );
	typeBoxes.forEach( function ( b ) {
		b.addEventListener( 'change', function () { typeBoxes[ 0 ].setCustomValidity( '' ); } );
	} );
	function invalid( field, text ) {
		field.setCustomValidity( text );
		field.reportValidity();
		return false;
	}
	function selectedSectors() {
		return Array.prototype.slice.call( root.querySelectorAll( '#sector-choices input:checked' ) ).map( function ( i ) { return i.value; } );
	}
	function oneLine( s ) { return String( s || '' ).replace( /\s+/g, ' ' ).trim(); }
	/** The categories, remarks and links are folded into the description text (no new database field). */
	function folded( selected ) {
		var lines = [ form.elements.description.value.trim(), '', 'Directory categories: ' + selected.map( function ( s ) { return s.choice.value; } ).join( ', ' ) ];
		selected.forEach( function ( s ) {
			var remarks = oneLine( s.panel.querySelector( '[name=remarks]' ).value );
			if ( remarks ) {
				lines.push( '[' + s.choice.value + '] Remarks: ' + remarks );
			}
			Array.prototype.forEach.call( s.links.children, function ( row, i ) {
				lines.push( '[' + s.choice.value + '] Link ' + ( i + 1 ) + ' (' + row.querySelector( 'select' ).value + '): ' + row.querySelector( '[name=referenceUrl]' ).value.trim() + ' - ' + oneLine( row.querySelector( '[name=referenceGist]' ).value ) );
			} );
		} );
		return lines.join( '\n' );
	}
	/** 0.1.5: the same categories, remarks and links as structured data (the folded text above is still sent too). */
	function directoryOf( selected ) {
		return selected.map( function ( s ) {
			return {
				category: s.choice.value,
				remarks: oneLine( s.panel.querySelector( '[name=remarks]' ).value ),
				links: Array.prototype.map.call( s.links.children, function ( row ) {
					return { type: row.querySelector( 'select' ).value, url: row.querySelector( '[name=referenceUrl]' ).value.trim(), gist: oneLine( row.querySelector( '[name=referenceGist]' ).value ) };
				} ),
			};
		} );
	}
	function check() {
		var title = form.elements.title, desc = form.elements.description;
		if ( ! chosenType() ) {
			return invalid( typeBoxes[ 0 ], 'Choose what you would like to share.' );
		}
		if ( title.value.trim().length < L.titleMin ) {
			return invalid( title, 'Give it a title of at least 5 characters.' );
		}
		if ( desc.value.trim().length < L.descMin ) {
			return invalid( desc, 'Tell us a little more (at least 10 characters).' );
		}
		var selected = panels.filter( function ( p ) { return p.choice.checked; } );
		if ( ! selected.length ) {
			return invalid( choices[ 0 ], 'Select at least one directory category.' );
		}
		var rows = [];
		selected.forEach( function ( p ) { rows = rows.concat( Array.prototype.slice.call( p.links.children ) ); } );
		for ( var i = 0; i < rows.length; i++ ) {
			var type = rows[ i ].querySelector( 'select' ), url = rows[ i ].querySelector( '[name=referenceUrl]' ), gist = rows[ i ].querySelector( '[name=referenceGist]' );
			if ( ! type.value ) {
				return invalid( type, 'Please complete this field.' );
			}
			if ( ! /^https?:\/\//i.test( url.value.trim() ) ) {
				return invalid( url, 'Enter a link beginning with https:// or http://.' );
			}
			if ( ! gist.value.trim() ) {
				return invalid( gist, 'Please complete this field.' );
			}
		}
		var sectors = selectedSectors();
		if ( ! sectors.length ) {
			return sectorBox.getAttribute( 'data-loaded' ) ? sectorInvalid( 'Choose at least one sector.' ) : ( say( sectorStatus.textContent || 'Sectors could not be loaded. Please reload the page.' ), false );
		}
		if ( sectors.length > L.sectorsMax ) {
			return sectorInvalid( 'Too many sectors chosen (20 at most).' );
		}
		for ( var p = 0; p < photos.length; p++ ) {
			if ( ! photos[ p ].alt.value.trim() ) {
				return invalid( photos[ p ].alt, 'Describe the photo in a few words (for people who cannot see it).' );
			}
		}
		if ( folded( selected ).length > L.folded ) {
			return invalid( desc, 'Your description, remarks and links are too long together (2000 characters at most). Please shorten them.' );
		}
		return selected;
	}
	function chosenType() {
		var on = typeBoxes.filter( function ( b ) { return b.checked; } )[ 0 ];
		return on ? on.value : '';
	}
	var FIELD = { title: 'title', description: 'description' };
	function fail( res ) {
		busy = false;
		form.querySelector( 'button[type=submit]' ).disabled = false;
		var b = res.body || {};
		if ( res.status === 401 ) {
			showGuest();
			say( '' );
			return;
		}
		var saved = draftId ? ' Your draft is saved; fix this and press Submit for Review again.' : '';
		var fe = b.fieldErrors || {}, keys = Object.keys( fe );
		if ( errs ) { // 0.1.18: every problem at its own field (title, description, type, sectors, photos, robot), the rest at Send
			var at = {}, text0 = b.message || 'Something went wrong. Please try again.';
			if ( res.status === 429 ) {
				text0 = 'Lots of people are sending contributions right now. Please try again in a minute.';
			} else if ( res.status === 503 ) {
				text0 = 'Contributions are not open yet. Please try again later.';
			}
			keys.forEach( function ( k ) {
				// a photo's description the app refused: at the photo that was being uploaded (they go one by one), else the first
				var key = k === 'alt' ? ( photos.length ? 'photo-' + ( uploading >= 0 && uploading < photos.length ? uploading + 1 : 1 ) + '-alt' : 'photo' ) : k;
				at[ key ] = ( at[ key ] ? at[ key ] + ' ' : '' ) + fe[ k ];
			} );
			if ( ! keys.length ) {
				at[ 'DUPLICATE' === b.error ? 'title' : 'form' ] = text0; // "the same as something already sent": about its title
			}
			if ( keys.length && b.message && ! fe.title && 'DUPLICATE' === b.error ) {
				at.title = b.message;
			}
			errs.showServer( at, 'form' );
			say( saved.trim() );
			return;
		}
		for ( var i = 0; i < keys.length; i++ ) {
			var k = keys[ i ], el = null;
			if ( FIELD[ k ] ) {
				el = form.elements[ FIELD[ k ] ];
			} else if ( k === 'type' ) {
				el = typeBoxes[ 0 ];
			} else if ( k === 'sectors' ) {
				openPanel( true );
				el = sectorSearch;
			} else if ( k === 'alt' || k === 'photo' ) {
				el = photoFile;
			} else if ( k === 'robots' ) { // 0.1.11 (a fixed robot has no field: the message below says it)
				el = robotChoices.querySelector( 'select' );
			}
			if ( el ) {
				el.setCustomValidity( fe[ k ] );
				el.reportValidity();
				break;
			}
		}
		var text = b.message || 'Something went wrong. Please try again.';
		if ( res.status === 429 ) {
			text = 'Lots of people are sending contributions right now. Please try again in a minute.';
		} else if ( res.status === 503 ) {
			text = 'Contributions are not open yet. Please try again later.';
		}
		say( text + saved );
	}
	form.addEventListener( 'submit', function ( event ) {
		event.preventDefault();
		if ( ! me || busy ) {
			return;
		}
		say( '' );
		var selected;
		if ( errs ) { // 0.1.18: every problem at once, the page moves to the first one
			if ( ! errs.validate() ) {
				return;
			}
			selected = selectedPanels();
		} else {
			selected = check();
			if ( ! selected ) {
				return;
			}
		}
		busy = true;
		uploading = -1;
		form.querySelector( 'button[type=submit]' ).disabled = true;
		var payload = { type: chosenType(), typeChosen: true, sectors: selectedSectors(), title: form.elements.title.value.trim(), description: folded( selected ), directory: directoryOf( selected ), shareContact: !! form.elements.shareContact.checked, fromSectorPage: draftId === null && openedFromSector, robots: robotAnswers(), fromRobotPage: draftId === null && !! pageRobot && selectedSectors().indexOf( pageRobot.sector ) >= 0, robotType: '', role: me.stakeholder || '', district: '', website: form.elements.website.value };
		var first = draftId === null ? call( 'POST', '/api/contributions', payload ) : call( 'PATCH', '/api/contributions/' + draftId, payload );
		first.then( function ( r ) {
			if ( ! r.ok ) {
				return fail( r );
			}
			if ( r.body.id === 0 ) { // the bot trap was filled: nothing was stored; show the normal ending
				return done();
			}
			draftId = r.body.id || draftId;
			return removePhotos();
		} );
	} );
	function removePhotos() {
		if ( ! removedPhotos.length ) {
			return sendPhotos( 0 );
		}
		return call( 'DELETE', '/api/contributions/' + draftId + '/photos?photoId=' + encodeURIComponent( removedPhotos[ 0 ] ) ).then( function ( r ) {
			if ( ! r.ok && r.status !== 404 ) {
				return fail( r );
			}
			removedPhotos.shift();
			return removePhotos();
		} );
	}
	function sendPhotos( i ) {
		while ( i < photos.length && photos[ i ].sent ) {
			i++;
		}
		if ( i >= photos.length ) {
			return submitIt();
		}
		var data = new FormData();
		data.append( 'photo', photos[ i ].file );
		data.append( 'alt', oneLine( photos[ i ].alt.value ) );
		say( 'Uploading photo ' + ( i + 1 ) + '…' );
		uploading = i;
		return call( 'POST', '/api/contributions/' + draftId + '/photos', data, true ).then( function ( r ) {
			if ( ! r.ok ) {
				return fail( r ); // (fail() reads uploading: the app's answer is about this photo)
			}
			uploading = -1;
			photos[ i ].sent = true;
			return sendPhotos( i + 1 );
		} );
	}
	/* 0.1.7: no contact details are sent any more (the box "Let moderators contact me using my profile details" travels with the
	   contribution itself); details saved by an older form stay as they were */
	function submitIt() {
		return call( 'POST', '/api/contributions/' + draftId + '/submit' ).then( function ( s ) {
			return s.ok ? done() : fail( s );
		} );
	}
	function done() {
		busy = false;
		resetContribution();
		say( 'Thank you. Your contribution was sent for review. It stays pending and is not public until it is approved. See My Contributions below.' );
		renderHistory();
	}
	function resetContribution() {
		form.reset();
		photoProblem = '';
		if ( errs ) {
			errs.clearAll();
		}
		draftId = null;
		form.querySelector( 'button[type=submit]' ).disabled = false;
		Array.prototype.forEach.call( form.elements, function ( field ) { if ( field.setCustomValidity ) { field.setCustomValidity( '' ); } } );
		panels.forEach( function ( p ) {
			p.panel.hidden = p.panel.disabled = true;
			p.links.textContent = '';
			p.updateCount();
		} );
		photos.forEach( function ( ph ) { ph.row.remove(); } );
		photos = [];
		photoCount();
		removedPhotos = [];
		wantSectors = null;
		savedRobots = {};
		editRobot = null;
		typeOlder.hidden = true;
		openPanel( false );
		filterSectors();
		if ( sectorBox.getAttribute( 'data-loaded' ) ) {
			preselectSectors(); // back to the sector the page was opened for, if any
		}
		sectorsChanged();
		var editing = root.querySelector( '#rv-c2-editing' );
		if ( editing ) {
			editing.parentNode.removeChild( editing );
		}
	}

	/* ---------- 0.1.5: Edit an item that needs changes (the same form, filled in) ---------- */
	/* 0.1.19: Edit shows the normal list for every contribution, with its saved sectors as chips (at least one, up to 20, searchable),
	   the same as a new one, so a member whom a moderator asked to fix the sector can change it. (0.1.9 to 0.1.17 showed the sector of
	   an item started from a sector page as fixed text with no list.) Where the item was started is still recorded by the app, which
	   never changes it on Edit. This does not depend on the page Edit is opened on; a saved sector that is no longer offered is not
	   ticked, so the member chooses again. */
	function tickSectors( slugs ) {
		var boxes = sectorBox.querySelectorAll( 'input[name="sector"]' );
		wantSectors = slugs;
		if ( ! boxes.length ) {
			return; // the list is still loading: ticked when it arrives
		}
		Array.prototype.forEach.call( boxes, function ( b ) {
			b.checked = slugs.indexOf( b.value ) >= 0;
		} );
		wantSectors = null;
		showPicker();
		sectorsChanged();
	}
	function addSavedPhoto( p ) {
		var row = root.querySelector( '#photo-template' ).content.firstElementChild.cloneNode( true );
		var entry = { file: null, row: row, alt: row.querySelector( 'input' ), sent: true, savedId: p.id };
		row.querySelector( 'legend' ).textContent = 'Photo ' + ( photos.length + 1 ) + ' · already saved';
		entry.alt.value = p.alt || '';
		entry.alt.readOnly = true; // a saved photo's description cannot change: remove it and add it again instead
		row.querySelector( '.remove' ).addEventListener( 'click', function () {
			removedPhotos.push( p.id );
			photos.splice( photos.indexOf( entry ), 1 );
			row.remove();
			photoCount();
			photoFile.focus();
		} );
		photos.push( entry );
		photoBox.appendChild( row );
	}
	function startEdit( id ) {
		if ( busy ) {
			return;
		}
		say( '' );
		call( 'GET', '/api/contributions/' + encodeURIComponent( id ) ).then( function ( r ) {
			var c = r.ok && r.body ? r.body.contribution : null;
			if ( ! c || c.status !== 'changes_requested' ) {
				say( ( r.body && r.body.message ) || 'This contribution cannot be edited right now.' );
				return;
			}
			resetContribution();
			draftId = c.id;
			// 0.1.10: Edit keeps the type the member chose, and the member can change it. A contribution sent before the form asked
			// (typeChosen not true) has no choice to keep: nothing is ticked and the member picks one before sending it again.
			typeBoxes.forEach( function ( b ) { b.checked = c.typeChosen === true && b.value === c.type; } );
			typeOlder.hidden = c.typeChosen === true;
			form.elements.title.value = c.title || '';
			form.elements.description.value = c.description || '';
			( Array.isArray( c.directory ) ? c.directory : [] ).forEach( function ( d ) {
				var p = panels.filter( function ( x ) { return x.choice.value === d.category; } )[ 0 ];
				if ( ! p ) {
					return;
				}
				p.choice.checked = true;
				p.choice.dispatchEvent( new Event( 'change' ) );
				p.panel.querySelector( '[name=remarks]' ).value = d.remarks || '';
				( Array.isArray( d.links ) ? d.links : [] ).slice( 0, L.maxLinks ).forEach( function ( l ) {
					p.panel.querySelector( '.add' ).click();
					var row = p.links.lastElementChild;
					row.querySelector( 'select' ).value = l.type || '';
					row.querySelector( '[name=referenceUrl]' ).value = l.url || '';
					row.querySelector( '[name=referenceGist]' ).value = l.gist || '';
				} );
			} );
			// 0.1.11: the saved robots (one per sector, possibly switched off since), and a robot card's item keeps its robot as fixed text
			savedRobots = {};
			( Array.isArray( c.robots ) ? c.robots : [] ).forEach( function ( r ) { savedRobots[ r.sector ] = r; } );
			editRobot = null;
			if ( c.fromRobotPage === true && c.fromSectorPage === true && Array.isArray( c.robots ) && c.robots.length === 1 ) {
				editRobot = { sector: c.robots[ 0 ].sector, slug: c.robots[ 0 ].slug, name: c.robots[ 0 ].name };
			}
			tickSectors( Array.isArray( c.sectors ) ? c.sectors : [] );
			( Array.isArray( c.photos ) ? c.photos : [] ).slice( 0, L.photosMax ).forEach( addSavedPhoto );
			photoCount();
			form.elements.shareContact.checked = c.shareContact === true;
			var note = document.createElement( 'p' ), cancel = document.createElement( 'button' );
			note.className = 'notice';
			note.id = 'rv-c2-editing';
			note.setAttribute( 'role', 'status' );
			note.appendChild( document.createTextNode( 'Editing “' + ( c.title || '' ) + '”: make the changes the moderator asked for, then press Submit for Review. ' ) );
			cancel.type = 'button';
			cancel.textContent = 'Cancel editing';
			cancel.addEventListener( 'click', function () {
				resetContribution();
				say( '' );
			} );
			note.appendChild( cancel );
			form.insertBefore( note, form.firstChild );
			form.elements.title.focus();
		} );
	}

	/* ---------- start ---------- */
	photoCount();
	if ( ! api ) {
		$( '#rv-c2-unavailable' ).hidden = false;
		reveal();
		return;
	}
	call( 'GET', '/api/auth/me' ).then( function ( r ) {
		if ( r.ok && r.body && r.body.role && r.body.reviewer === true ) {
			routeReviewer(); // nothing was shown; the panel stays hidden while the browser leaves
			return;
		}
		if ( r.ok && r.body && r.body.role ) {
			showMember( { firstName: r.body.firstName, role: r.body.role, stakeholder: r.body.stakeholder || '' } );
		} else if ( r.status === 0 ) {
			$( '#rv-c2-unavailable' ).hidden = false;
		} else {
			showGuest();
		}
		reveal();
	} );
}() );
