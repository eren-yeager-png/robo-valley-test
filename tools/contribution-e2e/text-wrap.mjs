#!/usr/bin/env node
// TEXT-WRAPPING check: no text leaves its card, box, section or field. On the throw-away local stack (rig.mjs up: the app on 127.0.0.1
// with its own Postgres container, and the local WordPress), at 360, 768 and 1280 pixels wide, with long texts in the data and in the
// forms (lib/long-text.mjs: a 95-letter word, a 137-character file name, a 182-character link, a 90-character email address and a long
// name of ordinary words). On every page it measures:
//   * the page never scrolls sideways;
//   * every piece of text, and every form field, stays inside each box around it (a card, a field, a table cell, a button, a dialog,
//     the page), unless a box on the way scrolls sideways on purpose (a wide table inside its card, a row of chips) or cuts a one-line
//     title with "…" on purpose;
//   * a word shorter than 20 letters is never broken inside (only the long texts may be);
//   * wrapped text never covers a button, an image, an icon or a form field next to it.
// Screenshots: out/text-wrap/<label>/<page>-<width>.png; the measurements: out/text-wrap/<label>/results.json. Exit code 1 if a check
// failed. Our own headless browser behind the safety gate (lib/browser.mjs: pass your live site's host names in RV_E2E_BLOCK_HOSTS).
//   node tools/contribution-e2e/text-wrap.mjs --label before|after [--out <dir>] [--only app|wp]
import { mkdirSync, writeFileSync } from "node:fs";
import { join, resolve } from "node:path";
import { APP, OUT, USERS, WP, assertLocal, secrets } from "./lib/config.mjs";
import { sql, wp } from "./lib/docker.mjs";
import { seed } from "./lib/seed.mjs";
import { startBrowser } from "./lib/browser.mjs";
import { LONG_DESCRIPTION, LONG_EMAIL, LONG_FILE, LONG_NAME, LONG_REMARK, LONG_TITLE, LONG_URL, LONG_WORD } from "./lib/long-text.mjs";

const arg = (k, d = "") => { const i = process.argv.indexOf(`--${k}`); return i > 0 ? process.argv[i + 1] : d; };
const LABEL = arg("label", "after"), ONLY = arg("only", "");
const OUTDIR = join(resolve(arg("out", join(OUT, "text-wrap"))), LABEL);
const WIDTHS = [[360, 800], [768, 1024], [1280, 900]];
const J = JSON.stringify;
const sq = (v) => `'${String(v).replace(/'/g, "''")}'`;
const first = (out) => String(out).split(/\r?\n/)[0].trim(); // psql -tA prints the value, then the command tag
const MARK = LONG_WORD.slice(0, 20); // how the checks recognise a long text on a page ...
const MARKS = [MARK, LONG_FILE.slice(0, 20), LONG_URL.slice(12, 32), LONG_EMAIL.slice(0, 20), LONG_NAME.slice(0, 20)]; // ... any of them
const PNG = "iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mNkYPhfDwAChwGA60e6kgAAAABJRU5ErkJggg=="; // a 1 x 1 picture
assertLocal(APP);
assertLocal(WP);
mkdirSync(OUTDIR, { recursive: true });

// ---- measured in the page
const MEASURE = `(function(){
  var MARKS = ${J(MARKS)}, out = { hscroll: document.scrollingElement.scrollWidth > window.innerWidth + 1, outside: [], broken: [], covers: [], texts: 0, long: 0 };
  var styles = new Map();
  function st(e){ var s = styles.get(e); if (!s) { s = getComputedStyle(e); styles.set(e, s); } return s; }
  function name(e){ var s = e.tagName.toLowerCase(); if (e.id) s += '#' + e.id; var c = typeof e.className === 'string' ? e.className.trim() : ''; if (c) s += '.' + c.split(/\\s+/).slice(0, 2).join('.'); return s; }
  function gone(e){ for (var x = e; x && x !== document.documentElement; x = x.parentElement) { var s = st(x); if (s.display === 'none' || s.visibility === 'hidden' || s.opacity === '0') return true; if (x.getAttribute('aria-hidden') === 'true' || x.hidden) return true; } return false; }
  function srOnly(e){ for (var x = e; x && x !== document.body; x = x.parentElement) { var r = x.getBoundingClientRect(), s = st(x); if (s.position === 'absolute' && r.width <= 2 && r.height <= 2) return true; } return false; }
  function scrollsX(e){ return /(auto|scroll)/.test(st(e).overflowX); }
  function ellipsis(e){ var s = st(e); return s.textOverflow === 'ellipsis' && /(hidden|clip)/.test(s.overflowX); }
  // the boxes around a rectangle: it must stay inside each one, up to the page (the first box that scrolls sideways ends the walk)
  function check(L, R, from, label){
    for (var b = from; b && b !== document.documentElement; b = b.parentElement) {
      if (b !== from && scrollsX(b)) return;
      var s = st(b);
      if (s.display === 'inline' || s.display === 'contents') continue;
      if (ellipsis(b)) return;
      var r = b.getBoundingClientRect(), left = r.left + (parseFloat(s.borderLeftWidth) || 0), right = r.right - (parseFloat(s.borderRightWidth) || 0);
      if (R > right + 1 || L < left - 1) { out.outside.push({ text: label, box: name(b), by: Math.round(Math.max(R - right, left - L)) }); return; }
      if (s.position === 'fixed' || s.position === 'absolute') return; // its own layer (a dialog, a drawer): the page's boxes are not around it
    }
  }
  var controls = Array.prototype.filter.call(document.querySelectorAll('button, .btn, [role="button"], img, svg, input, select, textarea'), function(c){
    var r = c.getBoundingClientRect(); return r.width > 1 && r.height > 1 && !gone(c) && !c.closest('.recharts-wrapper');
  }).map(function(c){ return { el: c, r: c.getBoundingClientRect() }; });
  var LAYERS = 'dialog, [role="dialog"], [aria-modal="true"], .rv-pp-drawer, .rv-pp-modal, .cw-modal, .cw-drawer';
  // the box that cuts a text off (overflow hidden or clip, e.g. a one-line name with "…"; or a box that scrolls, e.g. a table with its
  // own height: the rows scrolled out of view are not on the screen): only the part inside it can cover anything
  function clipOf(e){ for (var x = e, i = 0; x && x !== document.body && i < 14; x = x.parentElement, i++) { var s = st(x); if (/(hidden|clip|auto|scroll)/.test(s.overflowX + ' ' + s.overflowY)) return x.getBoundingClientRect(); } return null; }
  var w = document.createTreeWalker(document.body, NodeFilter.SHOW_TEXT), n;
  while ((n = w.nextNode()) && out.texts < 8000) {
    if (!n.data.trim()) continue;
    var el = n.parentElement;
    // charts draw their own labels (SVG and positioned legends): not text in a box
    if (!el || el.closest('script,style,noscript,template,textarea,select,option,svg,head,.recharts-wrapper')) continue;
    if (gone(el) || srOnly(el)) continue;
    // the characters' boxes, spaces left out (a space at the end of a wrapped line may hang past the line's edge: that is normal)
    var rects = [], wm, wre = /\\S+/g;
    while ((wm = wre.exec(n.data))) {
      var wrg = document.createRange(); wrg.setStart(n, wm.index); wrg.setEnd(n, wm.index + wm[0].length);
      Array.prototype.forEach.call(wrg.getClientRects(), function(r){ if (r.width > 0.5 && r.height > 0.5) rects.push(r); });
    }
    if (!rects.length) continue;
    var L = Infinity, R = -Infinity;
    rects.forEach(function(r){ L = Math.min(L, r.left); R = Math.max(R, r.right); });
    if (R < 0 || L > window.innerWidth) continue; // parked off-screen on purpose (a "Skip to main content" link until it is focused)
    out.texts++;
    if (MARKS.some(function(k){ return n.data.indexOf(k) >= 0; })) out.long++;
    check(L, R, el, n.data.trim().slice(0, 50));
    var re = /[A-Za-z]{4,}/g, m; // a word of fewer than 20 letters is never broken inside ...
    while ((m = re.exec(n.data))) {
      if (m[0].length >= 20) continue;
      var s0 = m.index, e0 = m.index + m[0].length; // ... unless it is part of a long string (a file name, a link, an email address)
      while (s0 > 0 && !/\\s/.test(n.data[s0 - 1])) s0--;
      while (e0 < n.data.length && !/\\s/.test(n.data[e0])) e0++;
      if (e0 - s0 >= 20) continue;
      var wr = document.createRange(); wr.setStart(n, m.index); wr.setEnd(n, m.index + m[0].length);
      var ws = Array.prototype.filter.call(wr.getClientRects(), function(x){ return x.width > 0.5; });
      if (ws.length > 1 && Math.abs(ws[0].top - ws[ws.length - 1].top) > 2) out.broken.push(m[0] + ' in ' + name(el));
    }
    // an open drawer or dialog lies over the page: text inside it is compared with its own controls only, page text with the page's
    var layer = el.closest(LAYERS);
    var own = el.closest('button, a, [role="button"]'), cut = clipOf(el);
    if (own && /(absolute|fixed)/.test(st(own).position)) cut = { left: 0, right: -1, top: 0, bottom: -1 }; // an overlay button by design ("Show" in a password field)
    for (var i = 0; i < controls.length; i++) {
      var c = controls[i];
      if (c.el.contains(el) || el.contains(c.el) || st(c.el).position === 'fixed') continue;
      if ((c.el.closest(LAYERS) || null) !== (layer || null)) continue;
      for (var k = 0; k < rects.length; k++) {
        var t = rects[k];
        if (cut) t = { left: Math.max(t.left, cut.left), right: Math.min(t.right, cut.right), top: Math.max(t.top, cut.top), bottom: Math.min(t.bottom, cut.bottom) };
        var ox = Math.min(t.right, c.r.right) - Math.max(t.left, c.r.left), oy = Math.min(t.bottom, c.r.bottom) - Math.max(t.top, c.r.top);
        if (ox > 2 && oy > 2) { out.covers.push(n.data.trim().slice(0, 40) + ' over ' + name(c.el)); break; }
      }
    }
  }
  // form fields: the field itself stays inside its box (a long value scrolls inside a one-line field; a textarea wraps)
  Array.prototype.forEach.call(document.querySelectorAll('input:not([type=hidden]):not([type=checkbox]):not([type=radio]), select, textarea'), function(f){
    if (gone(f) || srOnly(f)) return;
    var r = f.getBoundingClientRect(); if (r.width < 2) return;
    check(r.left, r.right, f.parentElement, '[field ' + name(f) + ']');
  });
  // for review (not a failure): boxes that scroll sideways on purpose and do scroll here (a wide table inside its card)
  out.scrollers = Array.prototype.filter.call(document.querySelectorAll('body *'), function(e){ return e.clientWidth > 0 && e.scrollWidth > e.clientWidth + 1 && scrollsX(e) && !gone(e); })
    .slice(0, 6).map(function(e){ return name(e) + ' +' + (e.scrollWidth - e.clientWidth) + 'px'; });
  out.outside = out.outside.slice(0, 12); out.broken = out.broken.slice(0, 8); out.covers = out.covers.slice(0, 8);
  return out;
})()`;

const results = [];
let failed = 0;
const problems = (c) => [
  c.hscroll && "the page scrolls sideways",
  c.outside.length && `${c.outside.length} text(s) outside their box: ${c.outside.map((o) => `"${o.text}" by ${o.by}px out of ${o.box}`).join("; ")}`,
  c.broken.length && `word(s) broken inside: ${c.broken.join(", ")}`,
  c.covers.length && `text over a control: ${c.covers.join("; ")}`,
].filter(Boolean);

async function measure(b, page, w, { wantLong = true } = {}) {
  await b.ev("document.fonts && document.fonts.ready");
  await b.sleep(250);
  const c = await b.ev(MEASURE);
  const r = { page, width: w, c: c && typeof c === "object" ? c : { hscroll: false, outside: [{ text: `the measurement failed: ${String(c).slice(0, 120)}`, box: "-", by: 0 }], broken: [], covers: [], texts: 0, long: 0 } };
  const bad = problems(r.c);
  if (wantLong && !r.c.long) r.note = "no long text on this page (its sample data did not show here); measured as it is";
  r.problems = bad;
  results.push(r);
  if (bad.length) failed++;
  console.log(`${bad.length ? "FAIL" : "ok  "} ${page} ${w}${bad.length ? "  -> " + bad.join(" | ") : ""}`);
  await b.shot(join(OUTDIR, `${page}-${w}.png`), { full: true });
}

// ---- signing in, the app's own API
const pw = () => secrets().users;
async function signIn(b, who) {
  await b.send("Network.clearBrowserCookies");
  if (!who) return 200;
  await b.go(APP + "/login");
  return b.ev(`fetch('/api/auth/login',{method:'POST',headers:{'content-type':'application/json'},body:JSON.stringify(${J({ email: USERS[who].email, password: pw()[who] })})}).then(function(r){return r.status})`);
}
const as = async (b, who) => { const s = await signIn(b, who); if (s !== 200) throw new Error(`sign-in failed: ${who} (${s})`); };
const call = (b, method, path, body) => b.ev(`fetch(${J(path)},{method:${J(method)},credentials:'include',headers:{'content-type':'application/json'},body:${body === undefined ? "undefined" : J(J(body))}}).then(function(r){return r.json()})`);
const submit = (b, data, withPhoto) => b.ev(`(function(){var fd=new FormData();fd.append('data',${J(J({ refers: false, robotType: "not-sure", categories: ["Robotics"], suitableFor: [], learningPath: "", kind: "New idea", ...data }))});`
  + (withPhoto ? `fd.append('attachment',new File([Uint8Array.from(atob(${J(PNG)}),function(c){return c.charCodeAt(0)})],${J(LONG_FILE.replace(/\.jpg$/, ".png"))},{type:'image/png'}));` : "")
  + "return fetch('/api/cw/contributions',{method:'POST',credentials:'include',body:fd}).then(function(r){return r.json()})})()");
const step = async (b, id, action, extra = {}) => { const it = (await call(b, "GET", `/api/cw/review/${id}`)).item; return call(b, "POST", `/api/cw/review/${id}`, { action, rowVersion: it.rowVersion, proposed: it.proposed, notes: it.notes || "", ...extra }); };

// ---- the long texts in the throw-away data (once per database)
async function seedLong(b) {
  const has = (query) => Number(first(sql(query))) > 0; // each part is added once per database
  // a person with a long name and email address (listed only; never signs in)
  sql(`INSERT INTO users (full_name, email, mobile, role, district, preferred_language, age_category, password_hash, email_verification, must_change_password, is_moderator)
       VALUES (${sq(LONG_NAME)}, ${sq(LONG_EMAIL)}, '9876543210', 'TC', 'Guntur', 'English', 'adult', 'no-sign-in', 'email', false, false) ON CONFLICT (email) DO NOTHING`);
  // a robot type with a long name and description, and an old-form contribution with a long title
  sql(`INSERT INTO sector_robot_types (sector_id, slug, name, sort_order, description) SELECT id, 'wrap-check', ${sq("Robot " + LONG_WORD.slice(0, 70))}, 99, ${sq(LONG_DESCRIPTION.slice(0, 280))} FROM sectors WHERE slug = 'education' ON CONFLICT DO NOTHING`);
  const id = (email) => first(sql(`SELECT id FROM users WHERE email = ${sq(email)}`));
  if (!has(`SELECT count(*) FROM contributions WHERE title = ${sq(LONG_TITLE)}`)) {
    const old = first(sql(`INSERT INTO contributions (user_id, type, type_chosen, title, body) VALUES (${id(USERS.member.email)}, 'improve', true, ${sq(LONG_TITLE)}, ${sq(LONG_DESCRIPTION)}) RETURNING id`));
    sql(`INSERT INTO contribution_scopes (contribution_id, sector_id) SELECT ${old}, id FROM sectors WHERE slug = 'education'`);
    sql(`UPDATE contributions SET status = 'pending_review', submitted_at = now() - interval '1 day' WHERE id = ${old}`);
  }
  // an upload with a long file name (Upload history)
  const upload = LONG_FILE.replace(/\.jpg$/, ".xlsx");
  if (!has(`SELECT count(*) FROM upload_audit_log WHERE filename = ${sq(upload)}`))
    sql(`INSERT INTO upload_audit_log (user_id, action, result, filename, detail) VALUES (${id(USERS.admin.email)}, 'upload', 'rejected', ${sq(upload)}, ${sq("Row 2: " + LONG_WORD)})`);
  // the Student Dashboard of the student (the member under 18): a project, a club, a competition, a certificate and portfolio items
  if (!has(`SELECT count(*) FROM projects WHERE title = ${sq(LONG_TITLE)}`)) seedStudent(id(USERS.minor.email));
  if (!has(`SELECT count(*) FROM cw_contributions WHERE original->>'title' = ${sq(LONG_TITLE)}`)) await seedIdeas(b);
  console.log("long texts: in the throw-away data");
}
function seedStudent(st) {
  const project = first(sql(`INSERT INTO projects (title, summary, class_levels, kits) VALUES (${sq(LONG_TITLE)}, ${sq(LONG_DESCRIPTION)}, ARRAY['Class 9–10']::text[], ARRAY[${sq("Kit " + LONG_WORD.slice(0, 60))}]::text[]) RETURNING id`));
  const step1 = first(sql(`INSERT INTO project_steps (project_id, position, title, detail) VALUES (${project}, 1, ${sq("Step " + LONG_WORD.slice(0, 80))}, ${sq(LONG_DESCRIPTION.slice(0, 400))}) RETURNING id`));
  sql(`INSERT INTO project_steps (project_id, position, title, detail) VALUES (${project}, 2, 'Build the robot', 'Put the kit together.')`);
  sql(`INSERT INTO student_project_progress (user_id, step_id, completed_at) VALUES (${st}, ${step1}, now() - interval '2 days')`);
  const club = first(sql(`INSERT INTO clubs (name, kind, description) VALUES (${sq("Club " + LONG_WORD.slice(0, 100))}, 'club', ${sq(LONG_DESCRIPTION.slice(0, 480))}) RETURNING id`));
  sql(`INSERT INTO club_members (club_id, user_id, role, joined_on, achievement) VALUES (${club}, ${st}, 'captain', current_date - 30, ${sq("Best " + LONG_WORD.slice(0, 120))})`);
  sql(`INSERT INTO club_activities (club_id, title, held_on, detail) VALUES (${club}, ${sq("Meet " + LONG_WORD.slice(0, 120))}, current_date + 3, ${sq(LONG_URL)})`);
  const comp = first(sql(`INSERT INTO competitions (name, starts_on, ends_on, location, results_published_at) VALUES (${sq("Cup " + LONG_WORD)}, current_date - 20, current_date - 19, ${sq("Hall " + LONG_WORD.slice(0, 100))}, now() - interval '5 days') RETURNING id`));
  sql(`INSERT INTO competition_entries (competition_id, user_id, team_name, result, achievement) VALUES (${comp}, ${st}, ${sq("Team " + LONG_WORD.slice(0, 100))}, 'winner', ${sq("Prize " + LONG_WORD)})`);
  const png = `decode(${sq(PNG)}, 'base64')`;
  sql(`INSERT INTO certificates (user_id, title, issuer, issued_on, competition_id, file_name, mime, byte_size, file_sha256, data)
       SELECT ${st}, ${sq("Certificate " + LONG_WORD)}, ${sq("Issuer " + LONG_WORD)}, current_date - 4, ${comp}, ${sq(LONG_FILE.replace(/\.jpg$/, ".png"))}, 'image/png', octet_length(d), encode(sha256(d), 'hex'), d FROM (SELECT ${png} AS d) x`);
  sql(`INSERT INTO portfolio_items (user_id, kind, title, description, project_id, link_url) VALUES (${st}, 'work_sample', ${sq(LONG_TITLE)}, ${sq(LONG_DESCRIPTION)}, ${project}, ${sq(LONG_URL)})`);
  sql(`INSERT INTO portfolio_items (user_id, kind, title, description, file_name, mime, byte_size, file_sha256, data)
       SELECT ${st}, 'document', ${sq("Document " + LONG_WORD)}, 'A file with a long name.', ${sq(LONG_FILE.replace(/\.jpg$/, ".png"))}, 'image/png', octet_length(d), encode(sha256(d), 'hex'), d FROM (SELECT ${png} AS d) x`);
}
// ideas with long texts through the app's own form API, then a Moderator and the Admin move them along
async function seedIdeas(b) {
  const ids = {};
  const idea = async (who, key, data, photo = true) => { await as(b, who); const r = await submit(b, data, photo); if (!r.id) throw new Error(`submit failed (${key}): ${J(r).slice(0, 200)}`); ids[key] = r.id; };
  const long = { title: LONG_TITLE, description: LONG_DESCRIPTION, references: [{ url: LONG_URL, remarks: LONG_REMARK }, { url: LONG_URL + "&x=2", remarks: "" }] };
  await idea("member", "published", { ...long, sector: "education" });
  await idea("parent", "request", { ...long, title: "Robot club " + LONG_WORD.slice(0, 100), sector: "education" });
  await idea("minor", "declined", { ...long, title: "Garden " + LONG_WORD.slice(0, 100), sector: "education" }, false);
  await idea("mentor", "waiting", { ...long, title: "Farm " + LONG_WORD.slice(0, 100), sector: "agriculture-dairy" });
  await as(b, "mod");
  for (const k of ["published", "request"]) await step(b, ids[k], "send_request");
  await step(b, ids.declined, "decline", { reason: "Declined because " + LONG_WORD + " " + LONG_URL });
  await as(b, "admin");
  const it = (await call(b, "GET", `/api/cw/review/${ids.published}`)).item;
  await call(b, "POST", `/api/cw/review/${ids.published}`, { action: "preview", rowVersion: it.rowVersion, version: it.versions.length });
  const again = (await call(b, "GET", `/api/cw/review/${ids.published}`)).item;
  const p = await call(b, "POST", `/api/cw/review/${ids.published}`, { action: "publish", rowVersion: again.rowVersion });
  if (!p.item || p.item.status !== "published") console.log("note: publishing the long idea did not finish:", J(p).slice(0, 200));
}

// ---- the pages: [who signs in (null: nobody), page, address, ready]
const READY = "!!document.querySelector('main h1, main h2, .adm-main h1, .adm-main h2, h1')";
const appPages = () => {
  const longUser = first(sql(`SELECT id FROM users WHERE email = ${sq(LONG_EMAIL)}`));
  const oldId = first(sql(`SELECT id FROM contributions WHERE title = ${sq(LONG_TITLE)} ORDER BY id DESC LIMIT 1`));
  return [
    [null, "visitor-login", "/login"], [null, "visitor-join", "/join"], [null, "visitor-forgot-password", "/forgot-password"],
    ...["dashboard", "approvals", "moderation?sector=education", "moderation/sector/education", `moderation/${oldId}`, "sector-forms?sector=education",
      "sector-forms/education", "sectors?sector=education", "users", `users/${longUser}/view`, "community-ideas", "audit-log", "categories", "datasets",
      "login-activity", "reports", "settings", "upload", "upload-history"].map((p) => ["admin", "admin-" + p.replace(/[?/=&]+/g, "-").replace(/-+$/, ""), "/admin/" + p]),
    ["mod", "moderator-moderation", "/admin/moderation?sector=education"], ["mod", "moderator-sector-list", "/admin/moderation/sector/education"],
    ["mod", "moderator-workspace", "/admin/workspace"], ["mod", "moderator-my-contributions", "/my-contributions"],
    ...["", "/projects", "/portfolio", "/clubs", "/competitions", "/sectors?sector=education", "/notifications", "/profile"].map((p) => ["minor", "student-dashboard" + p.replace(/[?/=&]+/g, "-"), "/dashboard" + p]),
    ["minor", "student-my-contributions", "/my-contributions"],
    ...["", "/sectors?sector=education", "/sectors/education", "/contributions", "/notifications", "/profile"].map((p) => ["member", "teacher-dashboard" + p.replace(/[?/=&]+/g, "-"), "/dashboard" + p]),
    ["member", "teacher-my-contributions", "/my-contributions"],
    ["parent", "parent-dashboard", "/dashboard"], ["parent", "parent-my-contributions", "/my-contributions"],
    ["mentor", "contributor-sectors", "/dashboard/sectors?sector=agriculture-dairy"], ["mentor", "contributor-my-contributions", "/my-contributions"],
  ];
};
// a few states worth measuring: a drawer, a dialog, a form with long texts typed in
const OPEN = (sel) => `(function(){var rows=Array.prototype.filter.call(document.querySelectorAll('tr, li, .cw-item, .rv-pp-card'),function(r){return r.textContent.indexOf(${J(MARK)})>=0});var b=rows.length&&rows[0].querySelector(${J(sel)});if(b){b.click();return true}return false})()`;
const TYPE = `(function(){function set(f,v){var p=Object.getPrototypeOf(f),d=Object.getOwnPropertyDescriptor(p,'value');d.set.call(f,v);f.dispatchEvent(new Event('input',{bubbles:true}));f.dispatchEvent(new Event('change',{bubbles:true}))}
  var t=document.querySelector('.cw-modal [name=title], .rv-pp-modal [name=title], dialog [name=title], [name=title]'),d=document.querySelector('.cw-modal [name=description], .rv-pp-modal [name=description], dialog [name=description], [name=description]');
  if(t)set(t,${J(LONG_TITLE)});if(d)set(d,${J(LONG_DESCRIPTION)});return !!t})()`;
const INTERACTIONS = [
  ["mod", "moderator-moderation-drawer", "/admin/moderation?sector=education", OPEN("button, [data-act]"), "!!document.querySelector('.rv-pp-drawer, .cw-drawer, [role=dialog]')"],
  ["admin", "admin-publish-preview", "/admin/approvals", OPEN("[data-act=\"preview\"], button"), "!!document.querySelector('.cw-modal, .rv-pp-modal, [role=dialog]')"],
  ["mentor", "contributor-contribute-dialog", "/dashboard/sectors?sector=agriculture-dairy", "(function(){var q=document.querySelector('[data-quick]');if(q){q.click();return true}return false})()", "!!document.querySelector('.cw-modal [name=title], .rv-pp-modal [name=title], dialog [name=title]')", TYPE],
];

async function appRun(b) {
  await seedLong(b);
  for (const [who, page, path] of appPages()) {
    await signIn(b, who);
    for (const [w, h] of WIDTHS) {
      await b.viewport(w, h);
      await b.go(APP + path, READY);
      await measure(b, page, w, { wantLong: who !== null && !/notifications|profile|settings|login-activity|categories|datasets|upload$|reports/.test(page) });
    }
  }
  for (const [who, page, path, act, opened, then] of INTERACTIONS) {
    await signIn(b, who);
    for (const [w, h] of WIDTHS) {
      await b.viewport(w, h);
      await b.go(APP + path, READY);
      await b.waitFor(`document.body.textContent.indexOf(${J(MARK)}) >= 0 || /contribute-dialog/.test(${J(page)})`, 8000);
      const at = await b.ev("location.href");
      const did = await b.ev(act);
      const ok = did && (await b.waitFor(`(${opened}) || location.href !== ${J(at)}`, 8000)); // a drawer, a dialog, or its own page
      if (ok) await b.waitFor("document.readyState === 'complete'", 15000);
      if (ok && then) await b.ev(then);
      if (!ok) { results.push({ page, width: w, problems: ["could not open it"] }); failed++; console.log(`FAIL ${page} ${w}  -> could not open it`); continue; }
      await measure(b, page, w);
    }
  }
}

// ---- the website (local WordPress): the Contribute form with long texts typed in and long photo names, a sector page and a directory
// page with long texts in their content, Community Ideas with the published long idea
const WRAP_BLOCK = `<!-- rv-text-wrap-check --><h2>${LONG_WORD}</h2><p>${LONG_DESCRIPTION}</p><p><a href="${LONG_URL}">${LONG_URL}</a></p>`
  + `<table><tr><th>Robot</th><th>File</th><th>Link</th></tr><tr><td>${LONG_WORD}</td><td>${LONG_FILE}</td><td>${LONG_URL}</td></tr></table>`;
function addBlock(path) {
  const [parent, name] = path.split("/").filter(Boolean);
  const pid = first(wp(["post", "list", "--post_type=page", `--name=${parent}`, "--field=ID"]));
  const id = first(wp(["post", "list", "--post_type=page", `--name=${name}`, `--post_parent=${pid}`, "--field=ID"]));
  if (!id) return false;
  const content = wp(["post", "get", id, "--field=post_content"]);
  if (!content.includes("rv-text-wrap-check")) wp(["post", "update", id, `--post_content=${content}${WRAP_BLOCK}`]);
  return true;
}
const FILL_FORM = `(function(){function set(f,v){var p=Object.getPrototypeOf(f),d=Object.getOwnPropertyDescriptor(p,'value');d.set.call(f,v);f.dispatchEvent(new Event('input',{bubbles:true}));f.dispatchEvent(new Event('change',{bubbles:true}))}
  var t=document.querySelector('[name=title]'),d=document.querySelector('[name=description]');if(t)set(t,${J(LONG_TITLE)});if(d)set(d,${J(LONG_DESCRIPTION)});
  var add=Array.prototype.find.call(document.querySelectorAll('button'),function(x){return /add (another )?link/i.test(x.textContent)});
  if(add&&!document.querySelector('input[type=url]'))add.click();if(add)add.click();
  Array.prototype.forEach.call(document.querySelectorAll('input[type=url]'),function(u){set(u,${J(LONG_URL)})});
  Array.prototype.forEach.call(document.querySelectorAll('[name=remarks]'),function(r){set(r,${J(LONG_REMARK)})});
  var pf=document.getElementById('photo-file');
  if(pf){for(var i=0;i<2;i++){var dt=new DataTransfer();dt.items.add(new File([Uint8Array.from(atob(${J(PNG)}),function(c){return c.charCodeAt(0)})],${J(LONG_FILE)},{type:'image/png'}));pf.files=dt.files;pf.dispatchEvent(new Event('change',{bubbles:true}))}}
  return !!t})()`;
async function wpRun(b) {
  const sectorOk = addBlock("/robots-by-sector/agriculture-dairy/"), dirOk = addBlock("/robovalley-directory/agri-dairy/");
  await as(b, "member"); // the app's session cookie also reaches the local WordPress (same host), so the form is the signed-in one
  for (const [w, h] of WIDTHS) {
    await b.viewport(w, h);
    await b.go(WP + "/contribute-now/?sector=education", "(function(){var s=document.getElementById('sector-status');return !!document.querySelector('[name=title]') && (!s || s.hidden || !/Loading/.test(s.textContent))})()");
    await b.ev(FILL_FORM);
    await b.waitFor(`document.body.textContent.indexOf(${J(LONG_FILE.slice(0, 30))}) >= 0`, 6000);
    await measure(b, "wp-contribute-form", w, { wantLong: false });
  }
  await signIn(b, null);
  for (const [ok, page, path] of [[sectorOk, "wp-sector-page", "/robots-by-sector/agriculture-dairy/"], [dirOk, "wp-directory-sector-page", "/robovalley-directory/agri-dairy/"]]) {
    if (!ok) { console.log(`note: ${path} is not on the local WordPress; skipped`); continue; }
    for (const [w, h] of WIDTHS) { await b.viewport(w, h); await b.go(WP + path, "!!document.querySelector('.rv-contribute-btn--header')"); await measure(b, page, w); }
  }
  const sw = first(wp(["option", "get", "rv_contrib_switch_over"])) || "0";
  wp(["option", "update", "rv_contrib_switch_over", "1"]);
  try {
    for (const [w, h] of WIDTHS) { await b.viewport(w, h); await b.go(WP + "/community-ideas/", "!!document.querySelector('.rv-sg-card, .rv-cw-root *')"); await measure(b, "wp-community-ideas", w); }
  } finally {
    wp(["option", "update", "rv_contrib_switch_over", sw]);
  }
}

await seed();
const b = await startBrowser({ appGate: APP });
try {
  if (ONLY !== "wp") await appRun(b);
  if (ONLY !== "app") await wpRun(b);
} finally {
  writeFileSync(join(OUTDIR, "results.json"), J({ label: LABEL, widths: WIDTHS.map((x) => x[0]), results }, null, 1));
  await b.close();
}
console.log(`\n${results.length} page views at ${WIDTHS.map((x) => x[0]).join(", ")} px, ${failed} with a problem. Screenshots and results.json: ${OUTDIR}`);
process.exit(failed ? 1 : 0);
