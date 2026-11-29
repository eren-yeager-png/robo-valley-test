#!/usr/bin/env node
// CONTRIBUTION PORTAL check: every portal page in every role at 1440, 1024 and 390 pixels wide, on the throw-away local stack (rig.mjs
// up: the app on 127.0.0.1 with its own Postgres container) and in the standalone demo, with the checks the brief asks for:
//   no sideways scrolling, no overlapping blocks, no stretched buttons, no word broken in the middle, Sent dates on one line, and the
//   keyboard reaching the page with a visible focus ring;
// and a screenshot of each page, named <phase>-<role>-<page>-<width>-<label>.png. Our own headless browser behind the safety gate
// (lib/browser.mjs: pass your live site's host names in RV_E2E_BLOCK_HOSTS at run time). Exit code 1 if a check failed (--label after).
//   node tools/contribution-e2e/portal.mjs --label before|after [--out <dir>] [--only app|demo] [--demo <file>] [--phase A|B|C]
// --phase B adds the states of migration 030; --phase C (migration 031, plugin 1.6.0) the Plugins page and the WordPress side (it needs
// the throw-away WordPress too: rig.mjs wp-up).
import { existsSync, mkdirSync, writeFileSync } from "node:fs";
import { join, resolve } from "node:path";
import { pathToFileURL } from "node:url";
import { APP, OUT, ROOT, USERS, WP, assertLocal, secrets } from "./lib/config.mjs";
import { installPlugin, sql, wp } from "./lib/docker.mjs";
import { seed } from "./lib/seed.mjs";
import { startBrowser } from "./lib/browser.mjs";

const arg = (k, d = "") => { const i = process.argv.indexOf(`--${k}`); return i > 0 ? process.argv[i + 1] : d; };
const LABEL = arg("label", "after"), PHASE = arg("phase", "A"), ONLY = arg("only", "");
const OUTDIR = resolve(arg("out", join(OUT, "portal")));
const DEMO = resolve(arg("demo", join(ROOT, "docs", "reference", "contribution_demo.html")));
const WIDTHS = [[1440, 900], [1024, 768], [390, 844]];
const J = JSON.stringify;
mkdirSync(OUTDIR, { recursive: true });
const results = [];
let failed = 0;
const record = (r) => { results.push(r); const bad = problems(r); if (bad.length && LABEL === "after") failed++; console.log(`${bad.length ? "FAIL" : "ok  "} ${r.name} ${r.width}${bad.length ? "  -> " + bad.join("; ") : ""}`); };
const problems = (r) => [
  r.c.hscroll && "scrolls sideways", r.c.overlaps.length && `overlap: ${r.c.overlaps.join(", ")}`, r.c.stretched.length && `stretched: ${r.c.stretched.join(", ")}`,
  r.c.brokenCount && `${r.c.brokenCount} word(s) broken: ${r.c.broken.join(", ")}`, r.c.multiSent && `${r.c.multiSent} Sent date(s) on two lines`,
  r.focus && !r.focus.ok && `keyboard focus: ${r.focus.why}`, r.errors && r.errors.length && `script errors: ${r.errors.join(" | ").slice(0, 200)}`,
].filter(Boolean);

// ---- the checks, measured in the page (root: the page column, or the demo's main area)
const CHECKS = (rootSel) => `(function(){
  var root = document.querySelector(${J(rootSel)}) || document.body, vw = window.innerWidth;
  var hscroll = document.scrollingElement.scrollWidth > vw + 1;
  var col = root.querySelector('.rv-pp') || root;
  var kids = Array.prototype.filter.call(col.children, function (e) { var cs = getComputedStyle(e); return e.offsetParent !== null && cs.position !== 'fixed' && cs.position !== 'absolute' && e.getBoundingClientRect().height > 0; });
  var overlaps = [];
  for (var i = 0; i < kids.length; i++) for (var j = i + 1; j < kids.length; j++) {
    var a = kids[i].getBoundingClientRect(), b = kids[j].getBoundingClientRect();
    if (a.bottom > b.top + 1 && b.bottom > a.top + 1 && a.right > b.left + 1 && b.right > a.left + 1) overlaps.push((kids[i].className || kids[i].tagName) + ' / ' + (kids[j].className || kids[j].tagName));
  }
  var stretched = [];
  Array.prototype.forEach.call(root.querySelectorAll('.rv-pp .btn, .rv-pp .rv-contribute-btn, .rv-pp-drawer .btn'), function (btn) {
    if (!btn.offsetParent) return;
    var r = btn.getBoundingClientRect(), range = document.createRange(); range.selectNodeContents(btn);
    var c = range.getBoundingClientRect(), cs = getComputedStyle(btn);
    var pad = parseFloat(cs.paddingLeft) + parseFloat(cs.paddingRight) + parseFloat(cs.borderLeftWidth) + parseFloat(cs.borderRightWidth);
    if (r.width > c.width + pad + 32 && r.width > 160) stretched.push(btn.textContent.trim().slice(0, 30) + ' (' + Math.round(r.width) + 'px)');
  });
  var broken = [], count = 0, w = document.createTreeWalker(root, NodeFilter.SHOW_TEXT), n;
  while ((n = w.nextNode()) && count < 6000) {
    var el = n.parentElement;
    if (!el || !el.offsetParent || el.closest('script,style,textarea,code,.rv-pp-slug,[aria-hidden="true"],.cw-diff,.rv-fields-root,.rv-sector-card,.rvd-wp')) continue;
    var re = /[A-Za-z0-9]{4,}/g, m; // runs of letters and digits: a line may break at a hyphen, a dot or an @, never inside a run
    while ((m = re.exec(n.data))) {
      count++;
      var rg = document.createRange(); rg.setStart(n, m.index); rg.setEnd(n, m.index + m[0].length);
      var rects = Array.prototype.filter.call(rg.getClientRects(), function (x) { return x.width > 0.5; });
      if (rects.length > 1 && Math.abs(rects[0].top - rects[rects.length - 1].top) > 2) broken.push(m[0].slice(0, 30));
    }
  }
  var multiSent = Array.prototype.filter.call(root.querySelectorAll('.rv-pp-sent'), function (t) { var lh = parseFloat(getComputedStyle(t).lineHeight) || 20; return t.getBoundingClientRect().height > lh * 1.6; }).length;
  return { hscroll: hscroll, overlaps: overlaps, stretched: stretched.slice(0, 6), broken: broken.slice(0, 6), brokenCount: broken.length, multiSent: multiSent };
})()`;
const FOCUS = (rootSel) => `(function(){
  var root = document.querySelector(${J(rootSel)}) || document.body;
  var focusable = root.querySelectorAll('a[href], button:not([disabled]), input:not([disabled]), select:not([disabled]), textarea:not([disabled]), [tabindex]:not([tabindex="-1"])');
  if (!focusable.length) return { ok: true, why: '' }; // nothing on this page takes the keyboard
  var a = document.activeElement;
  if (!a || a === document.body) return { ok: false, why: 'nothing focused after Tab' };
  var cs = getComputedStyle(a), ring = (cs.outlineStyle !== 'none' && parseFloat(cs.outlineWidth) > 0) || (cs.boxShadow && cs.boxShadow !== 'none');
  return { ok: !!ring, why: ring ? '' : 'no visible ring on ' + (a.tagName + '.' + a.className).slice(0, 60) };
})()`;

/** Presses Tab (up to four times) until the keyboard is on something inside the page's own area. */
async function tabIn(b, rootSel) {
  for (let i = 0; i < 4; i++) {
    await b.send("Input.dispatchKeyEvent", { type: "keyDown", key: "Tab", code: "Tab", windowsVirtualKeyCode: 9 });
    await b.send("Input.dispatchKeyEvent", { type: "keyUp", key: "Tab", code: "Tab", windowsVirtualKeyCode: 9 });
    await b.sleep(120);
    if ((await b.ev(`(function(){var r=document.querySelector(${J(rootSel)}),a=document.activeElement;return !!(r&&a&&a!==r&&r.contains(a))})()`)) === true) return;
  }
}
async function measure(b, name, rootSel, w, h, { focus = false } = {}) {
  await b.sleep(250);
  const c = await b.ev(CHECKS(rootSel));
  await b.shot(join(OUTDIR, `${PHASE}-${name}-${w}-${LABEL}.png`), { full: true }); // before the keyboard check, so no focus ring is in the picture
  let f = null;
  if (focus) { await b.ev("document.activeElement && document.activeElement.blur(); window.scrollTo(0,0)"); await b.ev(`(function(){var m=document.querySelector(${J(rootSel)});if(m){m.setAttribute('tabindex','-1');m.focus();m.removeAttribute('tabindex');}})()`); await tabIn(b, rootSel); f = await b.ev(FOCUS(rootSel)); }
  const errors = b.errors.splice(0).filter((e) => !/favicon|rv-header-menu|DevTools/i.test(e));
  record({ name, width: w, c: typeof c === "object" ? c : { hscroll: false, overlaps: [], stretched: [], broken: [String(c)], brokenCount: 1, multiSent: 0 }, focus: f, errors });
}

// ---- the app: the portal's sample data (once per database), then every page of every role
const sq = (v) => `'${String(v).replace(/'/g, "''")}'`;
function seedSql() {
  sql("INSERT INTO sectors (slug, name, sort_order) VALUES ('manufacturing', 'Manufacturing', 40) ON CONFLICT (slug) DO NOTHING");
  for (const [sector, slug, name, order] of [["healthcare", "pharmacy-robots", "Pharmacy robots", 10], ["healthcare", "delivery-robots", "Delivery robots", 20], ["manufacturing", "cobots", "Cobots", 10], ["manufacturing", "robotic-arms", "Robotic arms", 20]]) {
    sql(`INSERT INTO sector_robot_types (sector_id, slug, name, sort_order) SELECT id, ${sq(slug)}, ${sq(name)}, ${order} FROM sectors WHERE slug = ${sq(sector)} ON CONFLICT DO NOTHING`);
  }
  if (Number(sql("SELECT count(*) FROM contributions WHERE title = 'Robot kit lending library at school'")) > 0) return;
  const first = (out) => String(out).split(/\r?\n/)[0].trim(); // psql -tA prints the value, then the command tag ("INSERT 0 1")
  const id = (email) => first(sql(`SELECT id FROM users WHERE email = ${sq(email)}`));
  const old = (who, title, status, sector, verifiedBy = "") => {
    const cid = first(sql(`INSERT INTO contributions (user_id, type, type_chosen, title, body) VALUES (${id(who)}, 'improve', true, ${sq(title)}, 'Made up for the portal check.') RETURNING id`));
    sql(`INSERT INTO contribution_scopes (contribution_id, sector_id) SELECT ${cid}, id FROM sectors WHERE slug = ${sq(sector)}`);
    sql(`UPDATE contributions SET status = ${sq(status)}, submitted_at = now() - interval '3 days', published_at = CASE WHEN ${sq(status)} = 'published' THEN now() - interval '1 day' END WHERE id = ${cid}`);
    if (verifiedBy) sql(`INSERT INTO contribution_reviews (contribution_id, reviewer_id, action) VALUES (${cid}, ${id(verifiedBy)}, 'verify')`);
  };
  old(USERS.minor.email, "Robot kit lending library at school", "pending_review", "education");
  old(USERS.member.email, "Lab safety checklist for robot kits", "changes_requested", "education");
  old(USERS.minor.email, "Line follower race day", "published", "education");
  old(USERS.parent.email, "Hospital delivery robot visit", "pending_review", "healthcare", USERS.mod.email);
}
const pw = () => secrets().users;
async function signIn(b, who) {
  await b.send("Network.clearBrowserCookies");
  await b.go(APP + "/login");
  return b.ev(`fetch('/api/auth/login',{method:'POST',headers:{'content-type':'application/json'},body:JSON.stringify(${J({ email: USERS[who].email, password: pw()[who] })})}).then(function(r){return r.status})`);
}
const call = (b, method, path, body) => b.ev(`fetch(${J(path)},{method:${J(method)},credentials:'include',headers:{'content-type':'application/json'},body:${body === undefined ? "undefined" : J(J(body))}}).then(function(r){return r.json()})`);
const submitIdea = (b, data) => b.ev(`(function(){var fd=new FormData();fd.append('data',${J(J({ refers: false, robotType: "not-sure", categories: [], suitableFor: [], learningPath: "", references: [], kind: "New idea", ...data }))});return fetch('/api/cw/contributions',{method:'POST',credentials:'include',body:fd}).then(function(r){return r.json()})})()`);
const step = async (b, id, action, extra = {}) => { const it = (await call(b, "GET", `/api/cw/review/${id}`)).item; return call(b, "POST", `/api/cw/review/${id}`, { action, rowVersion: it.rowVersion, proposed: it.proposed, notes: it.notes || "", ...extra }); };
async function seedIdeas(b) {
  if (Number(sql("SELECT count(*) FROM cw_contributions WHERE original->>'title' = 'Robot club starter pack'")) > 0) return;
  const ids = {};
  const as = async (who, key, data) => { if ((await signIn(b, who)) !== 200) throw new Error(`sign-in failed: ${who}`); const r = await submitIdea(b, data); if (!r.id) throw new Error(`submit failed: ${J(r)}`); ids[key] = r.id; };
  await as("member", "club", { title: "Robot club starter pack", description: "Everything a school needs to start a robot club in one week: kits, a plan and a poster.", sector: "education", categories: ["Robotics"], suitableFor: ["K6–K8", "K9–K10"], learningPath: "Make" });
  await as("parent", "kids", { title: "Line follower kit that is safe for young children", description: "A line follower robot kit with no sharp parts that children can build with a parent.", sector: "education", categories: ["STEAM"], suitableFor: ["K1–K5"], learningPath: "Make" });
  await as("minor", "solar", { title: "Solar sensor for the school garden", description: "A small solar powered sensor that tells us when the school garden needs water.", sector: "education", categories: ["STEAM"] });
  await as("mentor", "weed", { title: "Weeding robot open day for farmers", description: "Farmers watch a weeding robot work on a real field and ask the makers questions.", sector: "agriculture-dairy" });
  await as("mentor", "drone", { title: "Drone battery swap station", description: "A shared station in the village where farmers swap charged batteries for their spraying drones.", sector: "agriculture-dairy", robotType: "drone-sprayers", categories: ["Robotics"] });
  await as("member", "suggest", { kind: "Suggestion", refers: true, resource: { feature: "Robots by Sector", type: "Sector page", path: "Robots by Sector › Education", url: "", change: "Please add this field." }, title: "Coding robots", description: "Small robots that children program to learn coding, for the Education sector page.", sector: "education", categories: ["Robotics"] });
  await as("parent", "hospital", { title: "Hospital robot visit day for families", description: "Families visit a hospital that uses delivery robots and see how they work safely.", sector: "healthcare", categories: ["Robotics"] });
  if ((await signIn(b, "mod")) !== 200) throw new Error("sign-in failed: mod");
  for (const k of ["club", "kids", "drone"]) await step(b, ids[k], "send_request");
  await step(b, ids.solar, "decline", { reason: "This idea is about gardening rather than robots. Please send it with a robot it needs." });
  if ((await signIn(b, "admin")) !== 200) throw new Error("sign-in failed: admin");
  for (const k of ["club", "kids"]) {
    const it = (await call(b, "GET", `/api/cw/review/${ids[k]}`)).item;
    await call(b, "POST", `/api/cw/review/${ids[k]}`, { action: "preview", rowVersion: it.rowVersion, version: it.versions.length });
    const again = (await call(b, "GET", `/api/cw/review/${ids[k]}`)).item;
    const r = await call(b, "POST", `/api/cw/review/${ids[k]}`, { action: "publish", rowVersion: again.rowVersion });
    if (!r.item || r.item.status !== "published") console.log("note: publishing", k, "did not finish:", J(r).slice(0, 200));
  }
  console.log("portal sample data: added");
}

// Phase B (migration 030, --phase B): a few states worth seeing, in the throw-away data only: an idea a Moderator approved that waits for
// its publishing request, a field a plugin manages (a made-up plugin, its field and the field's registry row: from Phase C on the real
// registry is filled by the website's sync) and an archived field.
async function seedPhaseB(b) {
  if (Number(sql("SELECT count(*) FROM cw_contributions WHERE status = 'approved'")) === 0) {
    if ((await signIn(b, "member")) !== 200) throw new Error("sign-in failed: member");
    const r = await submitIdea(b, { title: "Robot reading buddy for the library", description: "A small robot that listens to children read aloud and helps them with hard words.", sector: "education", categories: ["Robotics"], suitableFor: ["K1–K5"] });
    if (!r.id) throw new Error(`submit failed: ${J(r)}`);
    if ((await signIn(b, "mod")) !== 200) throw new Error("sign-in failed: mod");
    const a = await step(b, r.id, "approve");
    if (!a.item || a.item.status !== "approved") console.log("note: approving did not finish:", J(a).slice(0, 200));
  }
  sql("INSERT INTO plugins (plugin_key, name, version, description) VALUES ('classroom-kit', 'Classroom Kit', '1.0.0', 'Adds robot kit fields to the Education sector.') ON CONFLICT (plugin_key) DO NOTHING");
  sql("INSERT INTO sector_robot_types (sector_id, slug, name, sort_order, source, plugin_key, description) SELECT id, 'kit-finder', 'Kit finder', 90, 'plugin', 'classroom-kit', 'Find the robot kits your school can borrow.' FROM sectors WHERE slug = 'education' ON CONFLICT DO NOTHING");
  sql("INSERT INTO plugin_fields (plugin_key, sector_id, field_slug, field_name, description, field_id) SELECT 'classroom-kit', r.sector_id, r.slug, r.name, r.description, r.id FROM sector_robot_types r JOIN sectors s ON s.id = r.sector_id WHERE s.slug = 'education' AND r.slug = 'kit-finder' AND r.plugin_key = 'classroom-kit' ON CONFLICT DO NOTHING");
  sql("INSERT INTO sector_robot_types (sector_id, slug, name, sort_order, status) SELECT id, 'old-kits', 'Old kits', 95, 'archived' FROM sectors WHERE slug = 'education' ON CONFLICT DO NOTHING");
  console.log("Phase B sample states: ready");
}

// Phase C (migration 031, plugin 1.6.0, --phase C): the throw-away WordPress's test plugin (rv-e2e-dummy-fields 1.1.0) registers its
// fields and the website sends them to the app, signed (the real sync, not a database insert): the Plugins page then lists a real plugin
// next to Phase B's made-up one (which WordPress does not have, so it shows as deactivated in WordPress), and its fields carry the
// "Added by plugin" badge in Sector Forms.
const DUMMY = join(ROOT, "tools", "contribution-e2e", "wp-plugins", "rv-e2e-dummy-fields");
const siteSync = () => JSON.parse(wp(["eval", "echo wp_json_encode( rv_contrib_plugin_sync( true ) );"]) || "{}");
async function seedPhaseC(b) {
  // Phase B's made-up plugin (WordPress never had it) starts each run as if WordPress had it, so the website's real sync below switches it
  // off the way it does a deactivated plugin: its field hidden, and Admin > Plugins says "Deactivated in WordPress"
  sql("UPDATE plugins SET wp_state = 'active', enabled = (admin_state = 'on'), uninstalled_at = CASE WHEN admin_state = 'uninstalled' THEN uninstalled_at END WHERE plugin_key = 'classroom-kit' AND wp_state <> 'active'");
  sql("UPDATE sector_robot_types SET status = 'active' WHERE plugin_key = 'classroom-kit' AND status = 'hidden' AND id IN (SELECT field_id FROM plugin_fields WHERE plugin_key = 'classroom-kit' AND state = 'hidden')");
  sql("UPDATE plugin_fields SET state = 'created' WHERE plugin_key = 'classroom-kit' AND state = 'hidden'");
  if (!/rv-e2e-dummy-fields/.test(wp(["plugin", "list", "--field=name", "--status=active"]))) installPlugin("rv-e2e-dummy-fields", DUMMY);
  wp(["option", "update", "rv_e2e_plugin_version", "1.1.0"]);
  wp(["option", "update", "rv_e2e_register_fields", "1"]);
  const r = siteSync();
  if (!r.ok) throw new Error(`the website's plugin sync did not work: ${J(r).slice(0, 300)}`);
  if (String(sql("SELECT admin_state FROM plugins WHERE plugin_key = 'rv-e2e-dummy-fields'")).trim() !== "on") { // an earlier run stopped half way
    if ((await signIn(b, "admin")) !== 200) throw new Error("sign-in failed: admin");
    await call(b, "POST", "/api/admin/plugins/rv-e2e-dummy-fields", { enabled: true });
  }
  console.log("Phase C: the website sent its plugins (rv-e2e-dummy-fields 1.1.0)");
}
// every width of one app page as one person
async function views(b, who, role, page, path, ready, rootSel = ".adm-main, main") {
  if ((await signIn(b, who)) !== 200) throw new Error(`sign-in failed: ${who}`);
  for (const [w, h] of WIDTHS) {
    await b.viewport(w, h);
    await b.go(APP + path, ready);
    await b.ev("document.fonts && document.fonts.ready");
    await measure(b, `${role}-${page}`, rootSel, w, h);
  }
}
// in THIS browser only, the Plugins page's request for its list answers an empty list: the answer a database gives before the website's
// first sync (the page and its code are the real ones; the database is not touched)
const EMPTY_LIST = `(function(){var f=window.fetch;window.fetch=function(u,o){if(/\\/api\\/admin\\/plugins(\\?|$)/.test(String(u))&&(!o||!o.method||o.method==='GET')){return Promise.resolve(new Response(JSON.stringify({success:true,plugins:[],syncConfigured:true}),{status:200,headers:{'content-type':'application/json'}}));}return f.apply(this,arguments);};})();`;
async function phaseCViews(b) {
  const fake = await b.send("Page.addScriptToEvaluateOnNewDocument", { source: EMPTY_LIST });
  try {
    await views(b, "admin", "admin", "plugins-empty", "/admin/plugins", "!!document.querySelector('.rv-pp-empty')");
  } finally {
    await b.send("Page.removeScriptToEvaluateOnNewDocument", { identifier: fake.result.identifier });
  }
  // the Admin switches the test plugin off (the real route), and what that does: the page, Sector Forms, a member's sector page
  if ((await signIn(b, "admin")) !== 200) throw new Error("sign-in failed: admin");
  const off = await call(b, "POST", "/api/admin/plugins/rv-e2e-dummy-fields", { enabled: false });
  if (!off.success) throw new Error(`switching the plugin off did not work: ${J(off).slice(0, 200)}`);
  try {
    await views(b, "admin", "admin", "plugins-disabled", "/admin/plugins", "!!document.querySelector('[data-toggle=\"rv-e2e-dummy-fields\"][aria-checked=\"false\"]')");
    await views(b, "admin", "admin", "sector-forms-plugin-disabled", "/admin/sector-forms?sector=agriculture-dairy", "!!document.querySelector('.rv-pp-table')");
    await views(b, "mentor", "contributor", "sectors-plugin-disabled", "/dashboard/sectors?sector=agriculture-dairy", "!!document.querySelector('.rv-sg, .rv-sector-cards')");
  } finally {
    await signIn(b, "admin");
    await call(b, "POST", "/api/admin/plugins/rv-e2e-dummy-fields", { enabled: true }); // back on
  }
  // the WordPress side (plugin 1.6.0): Community Ideas with the portal's sector grid (public while the switch is ON), and the plugin's
  // settings for the site's administrator (Fields added by other plugins: the registered plugins, the last sync, Sync now)
  const sw = wp(["option", "get", "rv_contrib_switch_over"]).trim() || "0";
  wp(["option", "update", "rv_contrib_switch_over", "1"]);
  try {
    await b.send("Network.clearBrowserCookies");
    for (const [w, h] of WIDTHS) {
      await b.viewport(w, h);
      await b.go(WP + "/community-ideas/", "!!document.querySelector('.rv-sg-card')");
      await b.ev("document.fonts && document.fonts.ready");
      await measure(b, "wpvisitor-community-ideas", ".rv-cw-root", w, h);
    }
  } finally {
    wp(["option", "update", "rv_contrib_switch_over", sw]);
  }
  await b.viewport(1440, 900);
  await b.go(WP + "/wp-login.php", "!!document.querySelector('#user_login')");
  await b.ev(`(function(){document.querySelector('#user_login').value=${J("local")};document.querySelector('#user_pass').value=${J(secrets().wpadmin)};document.querySelector('#wp-submit').click();})()`);
  if (!(await b.waitFor("location.pathname.indexOf('/wp-admin') === 0 && document.readyState === 'complete'", 30000))) throw new Error("the site's administrator could not sign in to WordPress");
  await b.go(WP + "/wp-admin/options-general.php?page=rv-contribution-workflow", "!!document.querySelector('.wrap a.button[href*=\"rv_contrib_sync_now\"]')");
  await measure(b, "wpadmin-plugin-settings", ".wrap", 1440, 900);
}

const BOTH = "before,after";
// [role (who signs in), page, address, ready, labels it applies to]
const APP_PAGES = () => {
  const parentId = String(sql(`SELECT id FROM users WHERE email = ${sq(USERS.parent.email)}`)).split(/\r?\n/)[0].trim();
  return [
    ["admin", "admin", "overview", "/admin/dashboard", "!!document.querySelector('.adm-main h1, .adm-main h2')", BOTH],
    ["admin", "admin", "publish-requests", "/admin/approvals", "!!document.querySelector('.rv-pp-table, .rv-pp-empty, .cw-item, .cw-empty')", BOTH],
    ["admin", "admin", "moderation", "/admin/moderation?sector=education", "!!document.querySelector('.rv-pp-table, .rv-pp-empty, .mod-sector')", BOTH],
    ["admin", "admin", "sector-forms", "/admin/sector-forms?sector=education", "!!document.querySelector('.rv-pp-table, .rv-pp-empty, .adm-table')", BOTH],
    ["admin", "admin", "sector-forms-suggested", "/admin/sector-forms?sector=education&tab=suggested", "!!document.querySelector('.rv-pp-table, .rv-pp-empty')", "after"],
    ["admin", "admin", "sector-form-education", "/admin/sector-forms/education", "!!document.querySelector('.adm-main section, .adm-main .rv-sector-headbar')", BOTH],
    ["admin", "admin", "sectors", "/admin/sectors?sector=education", "!!document.querySelector('.rv-pp-table, .adm-table')", BOTH],
    ["admin", "admin", "users-roles", "/admin/users", "!!document.querySelector('.adm-main table')", BOTH],
    ["admin", "admin", "view-as", `/admin/users/${parentId}/view`, "!!document.querySelector('.rv-pp-table, .rv-pp-empty, .cw-notice')", "after"],
    ["admin", "admin", "community-ideas", "/admin/community-ideas", "!!document.querySelector('.rv-site-body *')", "after"],
    ["admin", "admin", "audit-log", "/admin/audit-log", "!!document.querySelector('.rv-pp-table, .rv-pp-empty')", "after"],
    ["mod", "moderator", "moderation", "/admin/moderation?sector=education", "!!document.querySelector('.rv-pp-table, .rv-pp-empty, .mod-sector')", BOTH],
    ["mod", "moderator", "moderation-sector-list", "/admin/moderation/sector/education", "!!document.querySelector('.rv-pp-table, .mod-table, .adm-note, .rv-pp-empty')", BOTH],
    ["mod", "moderator", "workspace", "/admin/workspace", "!!document.querySelector('.rv-pp-table, .cw-item, .cw-empty, .rv-pp-empty')", BOTH],
    ["mod", "moderator", "my-contributions", "/my-contributions", "!!document.querySelector('.rv-pp-table, .rv-mine-table, .cw-notice')", BOTH],
    ["minor", "student", "sectors", "/dashboard/sectors?sector=education", "!!document.querySelector('.rv-sg, .rv-sector-cards')", BOTH],
    ["minor", "student", "my-contributions", "/my-contributions", "!!document.querySelector('.rv-pp-table, .rv-mine-table, .cw-notice')", BOTH],
    ["member", "teacher", "sectors", "/dashboard/sectors?sector=education", "!!document.querySelector('.rv-sg, .rv-sector-cards')", BOTH],
    ["member", "teacher", "sector-page", "/dashboard/sectors/education", "!!document.querySelector('.rv-sector-page')", BOTH],
    ["parent", "parent", "sectors", "/dashboard/sectors?sector=education", "!!document.querySelector('.rv-sg, .rv-sector-cards')", BOTH],
    ["parent", "parent", "my-contributions", "/my-contributions", "!!document.querySelector('.rv-pp-table, .rv-mine-table, .cw-notice')", BOTH],
    ["mentor", "contributor", "sectors", "/dashboard/sectors?sector=agriculture-dairy", "!!document.querySelector('.rv-sg, .rv-sector-cards')", BOTH],
    ["mentor", "contributor", "my-contributions", "/my-contributions", "!!document.querySelector('.rv-pp-table, .rv-mine-table, .cw-notice')", BOTH],
    ...(PHASE === "C" ? [
      ["admin", "admin", "plugins", "/admin/plugins", "!!document.querySelector('[data-plugin=\"rv-e2e-dummy-fields\"]')", "after"],
      ["admin", "admin", "sector-forms-plugin", "/admin/sector-forms?sector=agriculture-dairy", "!!document.querySelector('.rv-pp-table')", "after"],
    ] : []),
  ];
};
// a few pages in a state worth seeing: after opening a drawer or a tab (after only; the screens did not exist before)
const INTERACTIONS = [
  ["mod", "moderator", "moderation-edit-approve", "/admin/moderation?sector=agriculture-dairy", "!!document.querySelector('[data-act=\"edit\"]')", "document.querySelector('[data-act=\"edit\"]').click()", "!!document.querySelector('.rv-pp-drawer .cw-detail')"],
  ["admin", "admin", "publish-preview", "/admin/approvals", "!!document.querySelector('[data-act=\"preview\"]')", "document.querySelector('[data-act=\"preview\"]').click()", "!!document.querySelector('.cw-modal [data-pv-act]')"],
  ["admin", "admin", "add-field", "/admin/sector-forms?sector=healthcare", "!!document.querySelector('[data-add]')", "document.querySelector('[data-add]').click()", "!!document.querySelector('.rv-pp-modal')"],
  ["parent", "parent", "sectors-my-contributions-tab", "/dashboard/sectors?sector=education", "!!document.querySelector('[data-tab=\"mine\"]')", "document.querySelector('[data-tab=\"mine\"]').click()", "!!document.querySelector('[data-mine] .rv-pp-table, [data-mine] .rv-pp-empty')"],
  ...(PHASE === "B" ? [
    ["mod", "moderator", "moderation-approved", "/admin/moderation?sector=education&tab=approved", "!!document.querySelector('[data-act=\"send\"]')", "document.querySelector('[data-act=\"send\"]').focus()", "document.activeElement && document.activeElement.getAttribute('data-act') === 'send'"],
    ["admin", "admin", "field-edit", "/admin/sector-forms?sector=education", "!!document.querySelector('[data-edit]')", "document.querySelector('[data-edit]').click()", "!!document.querySelector('.rv-pp-drawer [data-fieldform]')"],
    ["admin", "admin", "add-sector", "/admin/sectors?sector=education", "!!document.querySelector('[data-sec=\"add\"]')", "document.querySelector('[data-sec=\"add\"]').click()", "!!document.querySelector('.rv-pp-modal [data-secform]')"],
    ["admin", "admin", "users-edit-sectors", "/admin/users", "!!document.querySelector('.rv-ms button')", "document.querySelector('.rv-ms button').click()", "!!document.querySelector('.rv-ms-list')"],
  ] : []),
  ...(PHASE === "C" ? [
    ["admin", "admin", "plugins-details", "/admin/plugins", "!!document.querySelector('[data-details=\"rv-e2e-dummy-fields\"]')", "document.querySelector('[data-details=\"rv-e2e-dummy-fields\"]').click()", "!!document.querySelector('.rv-pp-drawer')"],
    ["admin", "admin", "plugins-uninstall-confirm", "/admin/plugins", "!!document.querySelector('[data-uninstall=\"rv-e2e-dummy-fields\"]')", "document.querySelector('[data-uninstall=\"rv-e2e-dummy-fields\"]').click()", "!!document.querySelector('.rv-dlg')"],
  ] : []),
  ["mentor", "contributor", "contribute-dialog", "/dashboard/sectors?sector=agriculture-dairy", "!!document.querySelector('[data-quick]')", "(document.querySelector('[data-quick=\"drone-sprayers\"]') || document.querySelector('[data-quick]')).click()", "!!document.querySelector('.rv-pp-modal')"],
];

async function appRun(b) {
  seedSql();
  await seed(); // the people (idempotent)
  await seedIdeas(b);
  if (PHASE === "B" || PHASE === "C") await seedPhaseB(b);
  if (PHASE === "C") await seedPhaseC(b);
  for (const [who, role, page, path, ready, labels] of APP_PAGES()) {
    if (!labels.split(",").includes(LABEL)) continue;
    if ((await signIn(b, who)) !== 200) throw new Error(`sign-in failed: ${who}`);
    for (const [w, h] of WIDTHS) {
      await b.viewport(w, h);
      await b.go(APP + path, ready);
      await b.ev("document.fonts && document.fonts.ready");
      await measure(b, `${role}-${page}`, ".adm-main, main", w, h, { focus: w === 1440 });
    }
  }
  if (LABEL !== "after") return;
  for (const [who, role, page, path, ready, doIt, done] of INTERACTIONS) {
    if ((await signIn(b, who)) !== 200) throw new Error(`sign-in failed: ${who}`);
    for (const [w, h] of WIDTHS) {
      await b.viewport(w, h);
      await b.go(APP + path, ready);
      await b.ev(doIt); await b.waitFor(done, 8000);
      await measure(b, `${role}-${page}`, ".rv-pp-drawer, .cw-modal, .rv-pp-modal, .adm-main, main", w, h);
    }
  }
  if (PHASE === "C") {
    try {
      await phaseCViews(b);
    } finally {
      wp(["option", "update", "rv_e2e_register_fields", "0"]); // leave the site as the other checks expect: no plugin registers fields
      siteSync();
    }
  }
}

// ---- the standalone demo: every role, every page of its navigation
async function demoRun(b) {
  if (!existsSync(DEMO)) throw new Error(`no demo file at ${DEMO}`);
  const url = pathToFileURL(DEMO).href;
  for (const [w, h] of WIDTHS) {
    await b.viewport(w, h);
    await b.go(url, "!!document.querySelector('[data-role]')");
    await b.sleep(800);
    const roles = await b.ev("Array.prototype.map.call(document.querySelectorAll('[data-role]'), function (x) { return x.getAttribute('data-role'); })");
    for (const role of roles) {
      await b.ev(`document.querySelector('[data-role=${J(role)}]').click()`); await b.sleep(400);
      const pages = await b.ev("Array.prototype.map.call(document.querySelectorAll('.rvd-nav [data-page]'), function (x) { return x.getAttribute('data-page'); })");
      for (const page of pages) {
        await b.ev(`document.querySelector('.rvd-nav [data-page=${J(page)}]').click()`); await b.sleep(500);
        await b.ev("window.scrollTo(0, 0)");
        await measure(b, `demo-${role}-${page}`, "[data-main]", w, h, { focus: w === 1440 });
      }
    }
  }
}

const b = await startBrowser({ appGate: ONLY === "demo" ? undefined : APP });
try {
  await b.send("Emulation.setEmulatedMedia", { features: [{ name: "prefers-color-scheme", value: "light" }] }); // the computer's dark mode must not decide the colours
  if (ONLY !== "demo") { assertLocal(APP); await appRun(b); }
  if (ONLY !== "app") await demoRun(b);
} finally {
  b.close();
}
writeFileSync(join(OUTDIR, `${PHASE}-checks-${LABEL}.json`), J(results.map((r) => ({ name: r.name, width: r.width, problems: problems(r) })), null, 1));
console.log(`\n${results.length} page views, ${results.filter((r) => problems(r).length).length} with a problem${LABEL === "after" ? "" : " (before: recorded, not failed)"}. Screenshots in ${OUTDIR}`);
process.exit(failed ? 1 : 0);
