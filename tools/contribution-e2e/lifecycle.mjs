#!/usr/bin/env node
// WordPress lifecycle of robovalley-contribution on the throw-away site (rig.mjs up): never a duplicate page, the sector buttons come and
// go with the plugin, the administrator's per-field setting survives, switch OFF gives the current form back, and deactivating or
// uninstalling switches everything off (since 1.7.0 the current form is built in, so it goes with the plugin). Run it AFTER e2e.mjs or
// on a fresh site; it starts from switch OFF.
// 1.7.0 (ONE plugin): a site with the two separate plugins as released before (robovalley-contribution 1.6.0 and rv-contribution-v2
// 0.1.14, taken from git) gets 1.7.0 uploaded over robovalley-contribution: nothing fails while both are there, the separate plugin
// keeps serving the one form until an administrator's next admin page switches it off (with a notice, once), then the built-in copy
// serves it; the buttons and the settings stay as they were.
// 1.6.0: the settings version (rvd_db_version). 1.9.0: the plugin field reporting is gone (the app's admin Plugins module was removed):
// the upgrade no longer adds its options, rv_contribution_register_fields() still answers (doing nothing) so a plugin that calls it keeps
// working, and the settings page has no plugin section.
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
// script address on the Contribute page, one administrator's admin page (signed in to WordPress).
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
  check("1.7.0: the sector buttons and the settings version are as before", `${await buttons()} ${option("rvd_db_version")}`, "true 2");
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

  // ---- 1.6.0: the settings version; 1.9.0: no plugin field reporting any more (the app's admin Plugins module was removed)
  check("1.6.0: the stored settings are version 2 (rvd_db_version), set on activation", option("rvd_db_version"), "2");
  const REPORTING = ["rv_contrib_plugin_sync", "rv_contrib_plugin_files", "rv_contrib_uninstalled"]; // what 1.6.0-1.8.0 kept for it
  for (const o of REPORTING) { try { wp(["option", "delete", o]); } catch { /* not there */ } }
  wp(["option", "update", "rvd_db_version", "1"]);
  await code(`${W}/`); // any request runs the version check (plugins_loaded)
  check("1.6.0: an older settings version is brought up to date on the next request (no activation needed)", option("rvd_db_version"), "2");
  check("1.9.0: the upgrade no longer adds the plugin field reporting's options", REPORTING.map(option).join(" "), "(absent) (absent) (absent)");
  check("1.9.0: a plugin that still calls rv_contribution_register_fields() keeps working: the call answers and does nothing",
    wp(["eval", "echo var_export( rv_contribution_register_fields( 'some-plugin', array( 'name' => 'Some plugin' ) ), true );"]).trim(), "false");
  const settings = await adminPage("/wp-admin/options-general.php?page=rv-contribution-workflow");
  check("1.9.0: the settings page has no plugin field section and no Sync now", `${settings.status} ${/Fields added by other plugins|Sync now/.test(settings.html)}`, "200 false");
} catch (e) {
  fail++; console.log("FAIL crashed: " + String((e && e.stack) || e).slice(0, 600));
} finally {
  try { wp(["option", "delete", "rv_contrib_fields_off"]); } catch { /* not set */ }
  console.log(`lifecycle: ${pass} passed, ${fail} failed`);
  process.exitCode = fail ? 1 : 0;
}
