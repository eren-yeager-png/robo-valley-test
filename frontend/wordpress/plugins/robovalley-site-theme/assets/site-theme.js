/*
 * RoboValley Site Theme: the Auto / Light / Dark switch (bottom left) and the html[data-rv-theme] attribute.
 * The attribute is set first by the early script in <head> (before paint); this file keeps it in step:
 * - "auto" (nothing saved) follows the device setting, also when it changes while the page is open;
 * - "light" / "dark" is saved in this browser only (localStorage "rv-theme"), and follows other open tabs of the site.
 * No cookie and nothing sent to the server.
 */
(function () {
	"use strict";
	var KEY = "rv-theme";
	var root = document.documentElement;
	var media = window.matchMedia ? window.matchMedia("(prefers-color-scheme: dark)") : null;
	var memory = null; // the choice when localStorage is not available (private windows): this page only
	var buttons = [];

	function saved() {
		var v = memory;
		try {
			v = window.localStorage.getItem(KEY);
		} catch (e) {}
		return v === "dark" || v === "light" ? v : null;
	}

	function apply() {
		var choice = saved();
		root.setAttribute("data-rv-theme", choice || (media && media.matches ? "dark" : "light"));
		for (var i = 0; i < buttons.length; i++) {
			buttons[i].setAttribute("aria-pressed", buttons[i].getAttribute("data-rv-choice") === (choice || "auto") ? "true" : "false");
		}
	}

	function choose(choice) {
		memory = choice === "auto" ? null : choice;
		try {
			if (memory) window.localStorage.setItem(KEY, memory);
			else window.localStorage.removeItem(KEY);
		} catch (e) {}
		apply();
	}

	var ICONS = {
		light: '<svg viewBox="0 0 24 24" width="20" height="20" aria-hidden="true" focusable="false"><circle cx="12" cy="12" r="4.2" fill="currentColor"/><path d="M12 2.5v2.6M12 18.9v2.6M2.5 12h2.6M18.9 12h2.6M5.3 5.3l1.8 1.8M16.9 16.9l1.8 1.8M5.3 18.7l1.8-1.8M16.9 7.1l1.8-1.8" stroke="currentColor" stroke-width="2" stroke-linecap="round" fill="none"/></svg>',
		dark: '<svg viewBox="0 0 24 24" width="20" height="20" aria-hidden="true" focusable="false"><path d="M20.2 14.6A8.4 8.4 0 0 1 9.4 3.8a8.4 8.4 0 1 0 10.8 10.8z" fill="currentColor"/></svg>'
	};

	function build() {
		if (document.querySelector(".rv-theme-switch")) return;
		var box = document.createElement("div");
		box.className = "rv-theme-switch";
		box.setAttribute("role", "group");
		box.setAttribute("aria-label", "Colour theme");
		[["auto", "Auto", "Auto: follow my device"], ["light", "Light", "Light theme"], ["dark", "Dark", "Dark theme"]].forEach(function (b) {
			var btn = document.createElement("button");
			btn.type = "button";
			btn.className = "rv-theme-switch__btn";
			btn.setAttribute("data-rv-choice", b[0]);
			btn.setAttribute("title", b[2]);
			if (ICONS[b[0]]) {
				btn.innerHTML = ICONS[b[0]] + '<span class="rv-theme-switch__sr"></span>';
				btn.lastChild.textContent = b[1];
			} else {
				btn.textContent = b[1];
			}
			btn.addEventListener("click", function () {
				choose(b[0]);
			});
			buttons.push(btn);
			box.appendChild(btn);
		});
		document.body.appendChild(box);
		apply();
	}

	if (media) {
		var follow = function () {
			if (!saved()) apply();
		};
		if (media.addEventListener) media.addEventListener("change", follow);
		else if (media.addListener) media.addListener(follow);
	}
	window.addEventListener("storage", function (e) {
		if (e.key === KEY || e.key === null) apply();
	});

	if (document.body) build();
	else document.addEventListener("DOMContentLoaded", build);
})();
