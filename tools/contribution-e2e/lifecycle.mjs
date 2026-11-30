#!/usr/bin/env node
// WordPress lifecycle of robovalley-contribution on the throw-away site (rig.mjs up): never a duplicate page, the sector buttons come and
// go with the plugin, the administrator's per-field setting survives, switch OFF gives the current form back, and deactivating or
// uninstalling switches everything off (since 1.7.0 the current form is built in, so it goes with the plugin). Run it AFTER e2e.mjs or
// on a fresh site; it starts from switch OFF.
// 1.7.0 (ONE plugin): a site with the two separate plugins as released before (robovalley-contribution 1.6.0 and rv-contribution-v2
// 0.1.14, taken from git) gets 1.7.0 uploaded over robovalley-contribution: nothing fails while both are there, the separate plugin
// keeps serving the one form until an administrator's next admin page switches it off (with a notice, once), then the built-in copy
// serves it; the buttons, the settings and the signed sync stay as they were.
// 1.6.0 (Contribution Portal, Phase C): the settings version (rvd_db_version), and the fields another plugin registers (the test-only
// rv-e2e-dummy-fields): sent to the app, signed; created there; a clash skipped; deactivated -> hidden (not on the Contribute form);
// activated -> back; a new version adds a field; an Admin's "off" on the Plugins page stays off when the website sends its list again;
// deleted -> archived; installed again -> back. Needs the app's migrations 030 and 031.
//   node tools/contribution-e2e/lifecycle.mjs
import { execFileSync } from "node:child_process";
import { mkdirSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import { dirname, join } from "node:path";
import { APP, C, ROOT, STATE, USERS, WP as W, assertLocal, secrets } from "./lib/config.mjs";
import { docker, installPlugin, sql, wp } from "./lib/docker.mjs";

assertLocal(W);
const PLUGIN = join(ROOT, "frontend", "wordpress", "plugins", "robovalley-contribution");
const version = (readFileSync(join(PLUGIN, "robovalley-contribution.php"), "utf8").match(/^\s*\*\s*Version:\s*(\S+)/m) || [])[1];
const SECTOR = `${W}/robots-by-sector/agriculture-dairy/`;
let pass = 0, fail = 0;
const check = (n, got, want) => { if (got === want) { pass++; console.log("PASS " + n); } else { fail++; console.log(`FAIL ${n}  -> got [${got}], want [${want}]`); } };
const pages = () => wp(["post", "list", "--post_type=page", "--post_status=any", "--fields=post_name,post_status", "--format=csv"])
  .split("\n").filter((l) => /^(share-your-idea|community-ideas),/.test(l)).sort().join(" ");
const shortcodes = () => JSON.parse(wp(["post", "list", "--post_type=page", "--post_status=any", "--fields=ID,post_content", "--format=json"]))
  .filter((p) => /\[rv_contribution_form\]|\[rv_community_ideas\]/.test(p.post_content)).length;
// A page read (GET) is tried once more on a NETWORK error only: Apache may close a kept-alive connection just as the next request
// reuses it ("fetch failed"). An HTTP answer is never retried, so a wrong status or page still fails its check.
const get = async (u, opts) => {
  try { return await fetch(u, opts); } catch (e) {
    if (!(e instanceof TypeError)) throw e;
    await new Promise((r) => setTimeout(r, 300));
    return fetch(u, opts);
  }
};
const code = async (u) => (await get(u, { redirect: "manual" })).status;
const html = async (u) => (await get(u)).text();
/** The current form's own sector button (rv-contribution-v2) on the sector page: where it points. */
const v2btn = async () => { const tag = ((await html(SECTOR)).match(/<a\b[^>]*\brv-c2-sector-btn\b[^>]*>/) || [""])[0]; return (tag.match(/href="([^"]*)"/) || [])[1] || null; };
/** Whether the sector page loads the script that adds "Contribute to this sector" (header and fields). */
const buttons = async () => /assets\/js\/rv-sector\.js/.test(await html(SECTOR));
const option = (name) => { try { return wp(["option", "get", name]); } catch { return "(absent)"; } };
// 1.7.0 helpers: a plugin folder as released before 1.7.0 (git objects, byte for byte), a plugin's version and status, the form's
// script address on the Contribute page, one administrator's admin page (signed in to WordPress), the signed sync.
const BEFORE = "7e23506"; // main with robovalley-contribution 1.6.0 and rv-contribution-v2 0.1.14: what a live site had before 1.7.0
const released = (name) => {
  const dir = join(STATE, "released", name), base = `frontend/wordpress/plugins/${name}/`;
  rmSync(dir, { recursive: true, force: true });
  for (const f of execFileSync("git", ["-C", ROOT, "ls-tree", "-r", "--name-only", BEFORE, base], { encoding: "utf8" }).split("\n").filter(Boolean)) {
    mkdirSync(dirname(join(dir, f.slice(base.length))), { recursive: true });
    writeFileSync(join(dir, f.slice(base.length)), execFileSync("git", ["-C", ROOT, "show", `${BEFORE}:${f}`]));
  }
  return dir;
};
// new file times after a copy, as an upload writes them (PHP's opcache keeps a file whose time did not change)
const fresh = (name) => docker("exec", C.wp.container, "sh", "-c", `find /var/www/html/wp-content/plugins/${name} -type f -exec touch {} +`);
const plugin = (name, field) => { try { return wp(["plugin", "get", name, `--field=${field}`]).trim(); } catch { return "(none)"; } };
const formScript = async () => ((await html(`${W}/contribute-now/`)).match(/<script[^>]+src=['"]([^'"]*rv-contribution-v2\.js[^'"]*)['"]/) || [])[1] || "";
const forms = async () => ((await html(`${W}/contribute-now/`)).match(/id="rv-c2"/g) || []).length;
const adminPage = async (path = "/wp-admin/") => {
  const jar = new Map([["wordpress_test_cookie", "WP%20Cookie%20check"]]);
  const cookies = () => [...jar].map(([k, v]) => `${k}=${v}`).join("; ");
  const keep = (r) => { for (const c of r.headers.getSetCookie()) { const kv = c.split(";")[0], i = kv.indexOf("="); jar.set(kv.slice(0, i), kv.slice(i + 1)); } };
  keep(await fetch(`${W}/wp-login.php`, { method: "POST", redirect: "manual", headers: { "content-type": "application/x-www-form-urlencoded", cookie: cookies() },
    body: new URLSearchParams({ log: "local", pwd: secrets().wpadmin, "wp-submit": "Log In", redirect_to: `${W}${path}`, testcookie: "1" }) }));
  const r = await get(`${W}${path}`, { headers: { cookie: cookies() }, redirect: "manual" });
  return { status: r.status, html: await r.text() };
};
const syncOk = () => JSON.parse(wp(["eval", "echo wp_json_encode( rv_contrib_plugin_sync( true ) );"]) || "{}").ok === true;

try {
  wp(["option", "update", "rv_contrib_switch_over", "0"]);
  // ---- 1.7.0: from the two separate plugins to ONE ("Replace current with uploaded" over RoboValley Contribution)
  try { wp(["option", "delete", "rv_contrib_old_form_retired"]); } catch { /* not set */ }
  // as a live site had them: 1.6.0 first (it carries no form), then the separate form plugin (with 1.7.0 running it cannot be activated)
  installPlugin("robovalley-contribution", released("robovalley-contribution")); fresh("robovalley-contribution");
  installPlugin("rv-contribution-v2", released("rv-contribution-v2")); fresh("rv-contribution-v2");
  check("1.7.0 upgrade, before: both separate plugins active (1.6.0, and the form 0.1.14)",
    `${plugin("robovalley-contribution", "version")} ${plugin("rv-contribution-v2", "version")} ${plugin("rv-contribution-v2", "status")}`, "1.6.0 0.1.14 active");
  installPlugin("robovalley-contribution", PLUGIN); fresh("robovalley-contribution"); // the plugin stays active: no activation step runs
  check("1.7.0 upload while the separate form plugin is still active: no error, every page answers",
    `${plugin("robovalley-contribution", "version")} ${await code(`${W}/`)} ${await code(`${W}/contribute-now/`)} ${await code(SECTOR)}`, `${version} 200 200 200`);
  check("1.7.0 upload: until an administrator's next admin page the separate plugin serves the form, and there is ONE form",
    `${(await formScript()).includes("/plugins/rv-contribution-v2/assets/rv-contribution-v2.js?ver=0.1.14")} ${await forms()}`, "true 1");
  const admin1 = await adminPage();
  check("1.7.0: an administrator's admin page switches the separate plugin off and says so",
    `${admin1.status} ${plugin("rv-contribution-v2", "status")} ${/RoboValley Contribution now includes the Contribute form, so the separate plugin/.test(admin1.html)}`, "200 inactive true");
  check("1.7.0: from then on the built-in copy serves the ONE form, with the plugin's version",
    `${(await formScript()).includes(`/plugins/robovalley-contribution/rv-contribution-v2/assets/rv-contribution-v2.js?ver=${version}`)} ${await forms()}`, "true 1");
  check("1.7.0: the sector buttons, the settings version and the signed sync are as before", `${await buttons()} ${option("rvd_db_version")} ${syncOk()}`, "true 2 true");
  check("1.7.0: the notice is shown once", /RoboValley Contribution now includes the Contribute form/.test((await adminPage()).html), false);
  const row = (((await adminPage("/wp-admin/plugins.php")).html.match(/<tr[^>]*data-plugin="rv-contribution-v2\/rv-contribution-v2\.php"[\s\S]*?<\/tr>/) || [""])[0]);
  check("1.7.0: on the Plugins screen the separate plugin offers no Activate (it would load the same functions twice) and says where the form is",
    `${/action=activate/.test(row)} ${/Built into RoboValley Contribution/.test(row)}`, "false true");
  wp(["plugin", "delete", "rv-contribution-v2"]);
  check("1.7.0: the separate plugin deleted: the form and the buttons stay", `${await code(`${W}/contribute-now/`)} ${await forms()} ${await buttons()}`, "200 1 true");
  check("start: the two pages exist once, private (switch OFF)", pages(), "community-ideas,private share-your-idea,private");
  check("start: the sector page has the contribute buttons' script", await buttons(), true);
  wp(["option", "update", "rv_contrib_switch_over", "1"]);
  check("switch ON: both pages public", pages(), "community-ideas,publish share-your-idea,publish");
  check("switch ON: /contribute-now/ redirects", await code(`${W}/contribute-now/`), 301);
  wp(["option", "update", "rv_contrib_fields_off", "agriculture-dairy/drone-sprayers"]);
  wp(["plugin", "deactivate", "robovalley-contribution"]);
  check("deactivated (switch still ON): both pages private again", pages(), "community-ideas,private share-your-idea,private");
  check("deactivated: /contribute-now/ is the page itself (200) without the form: since 1.7.0 the form goes with the plugin", `${await code(`${W}/contribute-now/`)} ${await forms()}`, "200 0");
  check("deactivated: no contribute button of any kind on the sector page", `${await buttons()} ${await v2btn()}`, "false null");
  check("deactivated: a visitor gets 404 on the new form", await code(`${W}/share-your-idea/`), 404);
  wp(["plugin", "activate", "robovalley-contribution"]);
  check("reactivated (switch ON): still exactly two pages, public again, no duplicate", pages(), "community-ideas,publish share-your-idea,publish");
  check("reactivated: one page per shortcode", shortcodes(), 2);
  check("reactivated: redirect back", await code(`${W}/contribute-now/`), 301);
  check("reactivated: the buttons are back", await buttons(), true);
  check("reactivated: the administrator's per-field setting was kept", /agriculture-dairy\\?\/drone-sprayers/.test(await html(SECTOR)) && /drone-sprayers/.test(option("rv_contrib_fields_off")), true);
  wp(["option", "update", "rv_contrib_setup_version", "1.3.1"]);
  await code(`${W}/`); // any request runs the version check (plugins_loaded)
  check("after a version change the setup ran again (this version recorded)", option("rv_contrib_setup_version"), version);
  check("version change: still exactly two pages", pages(), "community-ideas,publish share-your-idea,publish");
  wp(["option", "update", "rv_contrib_switch_over", "0"]);
  check("switch OFF: private again", pages(), "community-ideas,private share-your-idea,private");
  check("switch OFF: no redirect", await code(`${W}/contribute-now/?sector=agriculture-dairy`), 200);
  // 1.8.0: like every contribute button it goes through the app's /contribute (which routes by role), carrying the current form
  check("switch OFF: the current form's button carries the current form (through the app's /contribute)", (await v2btn() || "").replace(/&#0?38;|&amp;/g, "&"),
    `${APP}/contribute?form=${encodeURIComponent(`${W}/contribute-now/`)}&sector=agriculture-dairy`);
  wp(["plugin", "uninstall", "robovalley-contribution", "--deactivate"]);
  check("uninstalled: the plugin's files are gone", /robovalley-contribution/.test(wp(["plugin", "list", "--field=name"])), false);
  check("uninstalled: its pages stay (an administrator decides), private", pages(), "community-ideas,private share-your-idea,private");
  check("uninstalled: its settings stay unless RV_CONTRIB_UNINSTALL_DELETE is set", /drone-sprayers/.test(option("rv_contrib_fields_off")), true);
  check("uninstalled: no contribute button of any kind, and no form (everything went with the plugin)", `${await buttons()} ${await v2btn()} ${await forms()}`, "false null 0");
  installPlugin("robovalley-contribution", PLUGIN);
  check("installed again: still exactly two pages (no duplicate), one per shortcode", `${pages()} ${shortcodes()}`, "community-ideas,private share-your-idea,private 2");
  check("installed again: the buttons and the built-in form are back", `${await buttons()} ${await forms()}`, "true 1");

  // ---- 1.6.0: the settings version and the fields other plugins register (the app's sync; migrations 030 and 031)
  check("1.6.0: the stored settings are version 2 (rvd_db_version), set on activation", option("rvd_db_version"), "2");
  wp(["option", "update", "rvd_db_version", "1"]);
  await code(`${W}/`); // any request runs the version check (plugins_loaded)
  check("1.6.0: an older settings version is brought up to date on the next request (no activation needed)", option("rvd_db_version"), "2");
  const DUMMY = join(ROOT, "tools", "contribution-e2e", "wp-plugins", "rv-e2e-dummy-fields");
  const syncNow = (force = false) => JSON.parse(wp(["eval", `echo wp_json_encode( rv_contrib_plugin_sync( ${force ? "true" : "false"} ) );`]) || "{}");
  const fieldState = (slug) => sql(`SELECT coalesce(r.status, '-') || '/' || pf.state FROM plugin_fields pf LEFT JOIN sector_robot_types r ON r.id = pf.field_id WHERE pf.plugin_key = 'rv-e2e-dummy-fields' AND pf.field_slug = '${slug}'`);
  const offered = async (slug) => (((await (await get(`${APP}/api/cw/form-config`)).json()).sectors || []).find((x) => x.slug === "agriculture-dairy")?.robots || []).some((r) => r.slug === slug);
  if (!/rv-e2e-dummy-fields/.test(wp(["plugin", "list", "--field=name", "--status=active"]))) installPlugin("rv-e2e-dummy-fields", DUMMY);
  wp(["option", "update", "rv_e2e_plugin_version", "1.0.0"]);
  wp(["option", "update", "rv_e2e_register_fields", "1"]);
  const first = syncNow();
  check("plugin fields: the website sends its plugins' fields, signed, and the app applies them", first.ok === true && first.plugins === 1, true);
  check("plugin fields: the plugin's field is created in the portal (Added by plugin), Active", fieldState("plugin-weather-station"), "active/created");
  check("plugin fields: the Contribute form offers it", await offered("plugin-weather-station"), true);
  check("plugin fields: a link code an admin's field already has is skipped; the admin's field is untouched",
    `${fieldState("drone-sprayers")} ${sql("SELECT r.source FROM sector_robot_types r JOIN sectors s ON s.id = r.sector_id WHERE s.slug = 'agriculture-dairy' AND r.slug = 'drone-sprayers'")}`, "-/skipped admin");
  check("plugin fields: an unchanged list is not sent again", syncNow().at, first.at);
  wp(["plugin", "deactivate", "rv-e2e-dummy-fields"]);
  syncNow();
  check("plugin deactivated: its field is hidden from members (the Contribute form no longer offers it)", `${fieldState("plugin-weather-station")} ${await offered("plugin-weather-station")}`, "hidden/hidden false");
  wp(["plugin", "activate", "rv-e2e-dummy-fields"]);
  syncNow();
  check("plugin activated again: its field is back", `${fieldState("plugin-weather-station")} ${await offered("plugin-weather-station")}`, "active/created true");
  wp(["option", "update", "rv_e2e_plugin_version", "1.1.0"]);
  syncNow();
  check("a new plugin version: its new field is added, the old one stays", `${fieldState("js-feed-planner")} ${fieldState("plugin-weather-station")}`, "active/created active/created");
  // the Plugins page: an Admin's switch (the app's admin route, signed in as the made-up admin); the website never switches it back on
  const login = await fetch(`${APP}/api/auth/login`, { method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify({ email: USERS.admin.email, password: secrets().users.admin }), redirect: "manual" });
  const cookie = login.headers.getSetCookie().map((c) => c.split(";")[0]).join("; ");
  const adminSwitch = async (body) => (await fetch(`${APP}/api/admin/plugins/rv-e2e-dummy-fields`, { method: "POST", headers: { "content-type": "application/json", cookie }, body: JSON.stringify(body) })).json();
  check("Plugins page: the Admin switches the plugin off: its fields are hidden from members",
    `${(await adminSwitch({ enabled: false })).success} ${fieldState("plugin-weather-station")} ${await offered("plugin-weather-station")}`, "true hidden/hidden false");
  wp(["option", "update", "rv_e2e_plugin_version", "1.2.0"]); // a change on the website: the list is sent again
  check("Plugins page: the website sends its list again (a new version): the plugin stays off (only an Admin switches it back on)",
    `${syncNow().ok} ${fieldState("plugin-weather-station")} ${fieldState("js-feed-planner")} ${await offered("plugin-weather-station")}`, "true hidden/hidden hidden/hidden false");
  check("Plugins page: the Admin switches it on: its fields are back",
    `${(await adminSwitch({ enabled: true })).success} ${fieldState("plugin-weather-station")} ${await offered("plugin-weather-station")}`, "true active/created true");
  wp(["plugin", "uninstall", "rv-e2e-dummy-fields", "--deactivate"]);
  check("plugin deleted: WordPress reported it (queued for the app)", option("rv_contrib_uninstalled").includes("rv-e2e-dummy-fields"), true);
  syncNow();
  check("plugin deleted: its fields are archived (never deleted; contributions keep them)", `${fieldState("plugin-weather-station")} ${fieldState("js-feed-planner")}`, "archived/archived archived/archived");
  check("plugin deleted: the app marked it uninstalled", sql("SELECT (uninstalled_at IS NOT NULL)::text || '/' || enabled::text FROM plugins WHERE plugin_key = 'rv-e2e-dummy-fields'"), "true/false");
  installPlugin("rv-e2e-dummy-fields", DUMMY);
  syncNow();
  check("plugin installed again: its fields are back", `${fieldState("plugin-weather-station")} ${fieldState("js-feed-planner")}`, "active/created active/created");
  check("a plugin never touched a contribution: the plugin's audit rows are plugin events only",
    sql("SELECT count(*) FROM audit_log WHERE actor_role = 'plugin' AND action NOT LIKE 'plugin\\_%'"), "0");
  check("the Audit Log has the Admin's switch (off, then on) with the Admin's name",
    sql("SELECT string_agg(action, ',' ORDER BY id) FROM (SELECT id, action FROM audit_log WHERE actor_role = 'admin' AND target_type = 'plugin' ORDER BY id DESC LIMIT 2) x"), "plugin_disable,plugin_enable");
  wp(["option", "update", "rv_e2e_register_fields", "0"]); // leave the site as the other checks expect: no plugin registers fields
  syncNow();
} catch (e) {
  fail++; console.log("FAIL crashed: " + String((e && e.stack) || e).slice(0, 600));
} finally {
  try { wp(["option", "delete", "rv_contrib_fields_off"]); } catch { /* not set */ }
  console.log(`lifecycle: ${pass} passed, ${fail} failed`);
  process.exitCode = fail ? 1 : 0;
}
