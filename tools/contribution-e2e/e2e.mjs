#!/usr/bin/env node
// END-TO-END check of the contribution workflow on the throw-away local stack (rig.mjs up): the app (next start) on 127.0.0.1 with its
// own Postgres container, and a throw-away WordPress with Astra, robovalley-contribution (this checkout; the current Contribute form is
// built into it since 1.7.0) and the test-only rv-e2e-dummy-fields plugin. Our own headless Chrome or Edge behind the
// safety gate (lib/browser.mjs). Prints PASS/FAIL per check; exit code 1 if any check failed. Screenshots go to tools/contribution-e2e/out/.
//   node tools/contribution-e2e/e2e.mjs [out dir]
import { mkdirSync, writeFileSync } from "node:fs";
import { join, resolve } from "node:path";
import { APP, OUT, STATE, USERS, WP as W, assertLocal, secrets } from "./lib/config.mjs";
import { sql, wp } from "./lib/docker.mjs";
import { startBrowser } from "./lib/browser.mjs";

const out = resolve(process.argv[2] || OUT);
assertLocal(APP); assertLocal(W);
mkdirSync(out, { recursive: true }); mkdirSync(STATE, { recursive: true });
const PNG = join(STATE, "sketch.png"); // a real 1x1 PNG for the attachment
writeFileSync(PNG, Buffer.from("iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mNk+M9QDwADhgGAWjR9awAAAABJRU5ErkJggg==", "base64"));
const pw = secrets().users;
const RUN = Date.now().toString(36).slice(-4).toUpperCase(); // titles of this run (the same database can be checked again)
const OLD_TITLE = `Old form still works: robot weeder trial ${RUN}`, SENT_TITLE = `Milking robot that sends a text when a cow looks unwell ${RUN}`, PUB_TITLE = `Milking robot that texts the farmer when a cow looks unwell ${RUN}`;
// Each run has its own member account (a copy of the made-up member, same password), so the app's limit of 10 ideas per member per
// day and its duplicate check never depend on earlier runs against the same throw-away database.
const WHO = { ...USERS, member: { ...USERS.member, email: `e2e-member-${RUN.toLowerCase()}@example.com` } };
const SECTOR = `${W}/robots-by-sector/agriculture-dairy/`;
const head = async (u) => { const r = await fetch(u, { redirect: "manual" }); return { status: r.status, location: r.headers.get("location"), cache: r.headers.get("cache-control") }; };
const J = JSON.stringify;
let pass = 0, fail = 0;
const check = (n, ok, d) => { ok ? pass++ : fail++; console.log((ok ? "PASS " : "FAIL ") + n + (!ok && d !== undefined ? "  -> " + J(d).slice(0, 500) : "")); };

// Everything about the sector page's buttons, measured in the page.
const SECTOR_INFO = `(function(){
  function r(e){if(!e)return null;var b=e.getBoundingClientRect();return {top:Math.round(b.top),bottom:Math.round(b.bottom),left:Math.round(b.left),right:Math.round(b.right),width:Math.round(b.width),height:Math.round(b.height)};}
  function vis(a){if(!a)return false;var c=getComputedStyle(a);return a.offsetWidth>0&&a.offsetHeight>0&&c.visibility==='visible'&&c.opacity==='1'&&c.display!=='none';}
  var hb=document.querySelectorAll('.rv-contribute-btn--header'),h=hb[0],cs=h?getComputedStyle(h):null;
  var t=document.querySelector('.entry-header .entry-title, h1.entry-title');
  var fields=Array.from(document.querySelectorAll('[data-rv-field-id]')).map(function(f){var a=f.querySelector(':scope > .rv-contribute-field .rv-contribute-btn--field[href]'),fc=getComputedStyle(f);return {id:f.getAttribute('data-rv-field-id'),href:a?a.getAttribute('href'):null,box:r(f),inner:Math.round(f.clientWidth-parseFloat(fc.paddingLeft)-parseFloat(fc.paddingRight)),btn:r(a),visible:vis(a)};});
  var tables=Array.from(document.querySelectorAll('.rv-fields-root table')).map(function(t){var w=t.closest('.rv-table-scroll'),tc=getComputedStyle(t);return {wrapped:!!w,scrolls:!!(w&&w.scrollWidth>w.clientWidth+1)||(t.scrollWidth>t.clientWidth+1&&/auto|scroll/.test(tc.overflowX)),inside:((w&&w.scrollWidth>w.clientWidth+1)?w:t).getBoundingClientRect().right<=window.innerWidth+1};});
  // the one-button rule (#103): every contribute button on the page (the RV Sector Bar's own "+ Contribution" is not ours), every
  // visible "Contribute to this sector", the buttons inside the page's content, and the test plugin's two fields with their buttons
  function ours(a){return !a.closest('.rv-sector-bar');}
  var named=Array.from(document.querySelectorAll('a,button')).filter(function(a){return ours(a)&&vis(a)&&/contribute to this sector/i.test(a.textContent);});
  var extra=['plugin-weather-station','js-feed-planner'].map(function(id){var s=document.querySelector('[data-rv-field="'+id+'"]');return {id:id,present:!!s,buttons:s?s.querySelectorAll('.rv-contribute-btn, .rv-contribute-field').length:0};});
  // the page's blocks, found WITHOUT the field script (since 1.9.1 it does not run on the website, so no field is marked
  // data-rv-field-id there): the page's own rich-text blocks and every section a plugin adds (on the server or by JavaScript), each
  // with its label, its box and the contribute buttons inside it
  var root=document.querySelector('.entry-content')||document.querySelector('.rv-fields-root')||document.body;
  var blocks=Array.from(root.querySelectorAll('.rv-rt, [data-rv-field]')).filter(function(e){return !e.parentElement.closest('.rv-rt, [data-rv-field]');}).map(function(e){var hd=e.querySelector('h1,h2,h3,h4');
    return {id:e.getAttribute('data-rv-field')||(hd?hd.textContent.trim():''),empty:!e.textContent.trim(),box:r(e),
      buttons:e.querySelectorAll('.rv-contribute-btn, .rv-contribute-field').length+Array.from(e.querySelectorAll('a,button')).filter(function(a){return /contribute to this sector/i.test(a.textContent);}).length};});
  return {headers:hb.length,href:h?h.getAttribute('href'):null,text:h?h.textContent.trim():'',head:r(h),title:r(t),visible:vis(h),
    style:cs?{border:cs.borderTopColor,bg:cs.backgroundColor,color:cs.color,radius:cs.borderTopLeftRadius,weight:cs.fontWeight}:null,
    fields:fields,blocks:blocks,hscroll:document.documentElement.scrollWidth>window.innerWidth+1,vw:window.innerWidth,vh:window.innerHeight,
    tables:tables,buttons:Array.from(document.querySelectorAll('.rv-contribute-btn')).filter(ours).length,named:named.length,
    fieldButtons:document.querySelectorAll('.rv-contribute-btn--field, .rv-contribute-field').length,
    inContent:document.querySelectorAll('.rv-fields-root .rv-contribute-btn, .rv-fields-root .rv-contribute-field').length,extra:extra};
})()`;
const overlap = (a, b) => a && b && a.left < b.right && b.left < a.right && a.top < b.bottom && b.top < a.bottom;
// 1.9.0: a page that lists sectors: every heading row (its heading text, its button's address and box, the heading's box)
const LIST_INFO = `(function(){
  function r(e){if(!e)return null;var b=e.getBoundingClientRect();return {top:Math.round(b.top),bottom:Math.round(b.bottom),left:Math.round(b.left),right:Math.round(b.right),width:Math.round(b.width),height:Math.round(b.height)};}
  function vis(a){if(!a)return false;var c=getComputedStyle(a);return a.offsetWidth>0&&a.offsetHeight>0&&c.visibility==='visible'&&c.opacity==='1'&&c.display!=='none';}
  var rows=Array.from(document.querySelectorAll('.rv-sector-headrow')).map(function(row){var h=row.querySelector('.rv-sector-headrow__text > :first-child'),d=row.querySelector('.rv-sector-headrow__text > :nth-child(2)'),a=row.querySelector('.rv-contribute-btn--header');
    return {heading:h?h.textContent.replace(/\\s+/g,' ').trim():'',desc:d?d.textContent.trim():'',href:a?a.getAttribute('href'):null,visible:vis(a),btn:r(a),head:r(h),text:r(row.querySelector('.rv-sector-headrow__text')),descColor:d?getComputedStyle(d).color:''};});
  var title=document.querySelector('.entry-header .entry-title, h1.entry-title');
  return {rows:rows,titleHasButton:!!(title&&title.closest('.rv-sector-headrow')),fields:document.querySelectorAll('.rv-contribute-btn--field').length,
    hscroll:document.documentElement.scrollWidth>window.innerWidth+1,vw:window.innerWidth,
    others:Array.from(document.querySelectorAll('.rv-sector-list-root h2, .rv-sector-list-root h3')).filter(function(h){return !h.closest('.rv-sector-headrow')}).map(function(h){return h.textContent.trim()})};
})()`;
// records in window.name (kept across the same-site redirect to the app) whether the member's form panel or the page's own heading was
// ever visible on the website page, checked every 10 ms from the first moment of the page: "rv-panel-seen: <what> at <ms>"
const PANEL_WATCH = (site) => `(function(){if(location.origin!==${JSON.stringify(site)})return;window.name='';var t0=performance.now(),t=setInterval(function(){
  var p=document.getElementById('rv-c2')||document.querySelector('.rv-cw-root .rv-panel'),h=document.querySelector('.entry-title');
  function seen(e){return !!e&&getComputedStyle(e).visibility==='visible'&&e.offsetHeight>0;}
  if(seen(p)||(p&&seen(h))){window.name='rv-panel-seen: '+(seen(p)?'panel':'heading')+' at '+Math.round(performance.now()-t0)+' ms';clearInterval(t);}},10);})()`;
// The lowest text contrast (WCAG ratio) among the elements matching a selector, against the background actually behind each one.
const CONTRAST = (sel) => `(function(){function rgb(c){return (c.match(/[0-9.]+/g)||[]).map(Number)}
  function lum(c){var a=rgb(c).slice(0,3).map(function(v){v/=255;return v<=0.03928?v/12.92:Math.pow((v+0.055)/1.055,2.4)});return 0.2126*a[0]+0.7152*a[1]+0.0722*a[2]}
  function bg(e){for(;e;e=e.parentElement){var b=getComputedStyle(e).backgroundColor,m=rgb(b);if(m.length<4||m[3]>0)return b}return 'rgb(255, 255, 255)'}
  var r=Array.from(document.querySelectorAll(${JSON.stringify(sel)})).filter(function(e){return e.offsetWidth>0&&e.textContent.trim()}).map(function(e){var a=lum(getComputedStyle(e).color),b=lum(bg(e));return (Math.max(a,b)+0.05)/(Math.min(a,b)+0.05)});
  return r.length?Math.round(Math.min.apply(null,r)*100)/100:0})()`;
const scheme = (value) => send("Emulation.setEmulatedMedia", { features: [{ name: "prefers-color-scheme", value }] });

const b = await startBrowser({ appGate: APP });
const { ev, go, viewport, shot, send, sleep, waitFor } = b;
const signIn = async (who) => { await send("Network.clearBrowserCookies"); await go(APP + "/login"); return ev(`fetch('/api/auth/login',{method:'POST',headers:{'content-type':'application/json'},body:JSON.stringify(${J({ email: WHO[who].email, password: pw[who] })})}).then(function(r){return r.status})`); };
const visitor = () => send("Network.clearBrowserCookies");
const text = () => ev("document.body.innerText");
const click = async (sel) => { await ev(`(function(){var e=document.querySelector(${J(sel)});if(e)e.click();return !!e})()`); await sleep(400); };
// works for plain inputs and for React-controlled ones (the native setter, then the events React listens to)
const setVal = (sel, v) => ev(`(function(){var e=document.querySelector(${J(sel)});var p=e.tagName==='TEXTAREA'?HTMLTextAreaElement.prototype:e.tagName==='SELECT'?HTMLSelectElement.prototype:HTMLInputElement.prototype;Object.getOwnPropertyDescriptor(p,'value').set.call(e,${J(v)});e.dispatchEvent(new Event('input',{bubbles:true}));e.dispatchEvent(new Event('change',{bubbles:true}));return true})()`);
const is404 = () => ev("document.body.classList.contains('error404')");
const badge = () => ev("(document.querySelector('.rv-pp-drawer .cw-detail .rv-badge, .cw-detail .rv-badge')||{}).textContent||''");
// the Contribution Portal's tables (Moderation, Publish Requests): a row by its code, and one of its buttons
const rowAct = (code, act) => ev(`(function(){var r=Array.from(document.querySelectorAll('tr[data-row]')).find(function(x){return x.textContent.indexOf(${J(code)})>-1});var b=r&&r.querySelector('[data-act="'+${J(act)}+'"]');if(b)b.click();return !!b})()`);
const rowText = (code) => ev(`(function(){var r=Array.from(document.querySelectorAll('tr[data-row]')).find(function(x){return x.textContent.indexOf(${J(code)})>-1});return r?r.textContent:''})()`);
const D = (sel) => `.rv-pp-drawer ${sel}`; // inside the side drawer (the table rows have buttons with the same names)
const drawerIs = (label) => `(document.querySelector('.rv-pp-drawer .cw-detail .rv-badge')||{}).textContent === ${J(label)}`;
const answerDialog = async (reason) => { await waitFor("!!document.querySelector('.rv-dlg [data-x=\"ok\"]')"); if (reason !== undefined) await setVal(".rv-dlg textarea", reason); await sleep(150); await click('.rv-dlg [data-x="ok"]'); };
// waits for the field the test plugin adds with JavaScript after loading (no field gets a button since 1.9.1, #103), then gives the sector
// script time to (not) add anything
const sectorPage = async (url = SECTOR) => { await go(url, "!!document.querySelector('.rv-contribute-btn--header')"); await waitFor("!!document.querySelector('[data-rv-field=\"js-feed-planner\"]')", 8000); await sleep(700); return ev(SECTOR_INFO); };
const blockOf = (info, id) => info.blocks.find((x) => x.id === id);
// a link's address, or null when there is no link: the check then FAILS with the details instead of stopping the whole run with an
// error (since 1.9.1 the website marks no fields, so a field and its button are not there to read: the old S6 and S10 crashed on that)
const urlOf = (href) => { try { return new URL(href); } catch { return null; } };
// every contribute button of ours on the screen right now, and every one inside a fixed or sticky box (nothing may stick to the bottom)
const ON_SCREEN = `(function(){function ours(a){return !a.closest('.rv-sector-bar');}
  function pinned(e){for(;e&&e!==document.body;e=e.parentElement){var p=getComputedStyle(e).position;if(p==='fixed'||p==='sticky')return true;}return false;}
  var all=Array.from(document.querySelectorAll('.rv-contribute-btn, .rv-contribute-field')).filter(ours);
  return {inView:all.filter(function(a){var b=a.getBoundingClientRect();return a.offsetWidth>0&&b.bottom>0&&b.top<window.innerHeight;}).length,pinned:all.filter(pinned).length,total:all.length};
})()`;
// 1.8.0: every contribute button goes through the app's /contribute (it routes by role on the server), carrying the form it opens
const routed = (href, form, sector, field) => { try { const u = new URL(href); return u.origin + u.pathname === `${APP}/contribute` && u.searchParams.get("form") === form
  && u.searchParams.get("sector") === sector && (field === undefined || u.searchParams.get("field") === field); } catch { return false; } };
// follows a link as a person would and waits until every redirect (the app's 303, the sign-in page) has settled
const land = async (href) => { await go(href); let last = "", same = 0; for (let i = 0; i < 60 && same < 5; i++) { await sleep(250); const now = await ev("location.href + '|' + document.readyState"); same = now === last && now.endsWith("complete") ? same + 1 : 0; last = now; } return ev("location.href"); };
const untilSql = async (q, want, ms = 10000) => { const end = Date.now() + ms; while (Date.now() < end) { if (sql(q) === want) return true; await sleep(250); } return false; };
const navCurrent = () => ev("(document.querySelector('#dash-nav a[aria-current=\"page\"], nav a[aria-current=\"page\"]')||{}).textContent||''");

try {
  sql(`INSERT INTO users (full_name, email, mobile, role, district, preferred_language, age_category, password_hash, email_verification, must_change_password, is_moderator)
       SELECT full_name, '${WHO.member.email}', mobile, role, district, preferred_language, age_category, password_hash, email_verification, false, false FROM users WHERE email = '${USERS.member.email}'`);
  await viewport(1366, 900);
  await scheme("light"); // screenshots do not depend on this computer's light or dark setting; the dark theme is checked in M
  wp(["option", "update", "rv_contrib_switch_over", "0"]);
  for (const o of ["rv_contrib_fields_off", "rv_e2e_hostile_css", "rv_e2e_suggested_fields"]) { try { wp(["option", "delete", o]); } catch { /* not set */ } }

  // ---------------------------------------------------------------- A. the current form (switch OFF) still works, unchanged
  const oldBefore = Number(sql("SELECT count(*) FROM contributions"));
  // A0: its sector picker, opened directly as a student, lists every active sector from the database; the status line is gone
  // (it would name the reason since rv-contribution-v2 0.1.15: "Sectors could not be loaded: ...")
  check("app sign-in (student)", (await signIn("minor")) === 200);
  await go(W + "/contribute-now/", "(function(){var s=document.getElementById('sector-status');return !!s && (s.hidden || s.textContent !== 'Loading sectors…')})()");
  const pickerWant = Number(sql("SELECT count(*) FROM sectors WHERE is_active AND NOT is_demo"));
  const picker = await ev("({status:(function(s){return s.hidden?'':s.textContent})(document.getElementById('sector-status')),n:document.querySelectorAll('#sector-choices input[name=\"sector\"]').length,off:document.getElementById('sector-toggle').disabled})");
  check("A0 the current form's sector picker lists every active sector from the database for a student, with no error line", picker.status === "" && picker.n === pickerWant && pickerWant > 1 && picker.off === false, { picker, pickerWant });
  // A0b (rv-contribution-v2 0.1.16): a link to a sector that is not open (archived, switched off) or unknown says so; nothing is chosen
  await go(W + "/contribute-now/?sector=not-a-sector", "(function(){var s=document.getElementById('sector-status');return !!s && (s.hidden || s.textContent !== 'Loading sectors…')})()");
  const gone = await ev("({note:(function(n){return n&&!n.hidden?n.textContent:''})(document.getElementById('sector-gone')),picker:!document.getElementById('sector-picker').hidden,ticked:document.querySelectorAll('#sector-choices input:checked').length})");
  check("A0b a link to a sector that is not open says so above the question, and chooses nothing", /not open for contributions right now, so none is chosen/.test(gone.note) && gone.picker && gone.ticked === 0, gone);
  check("app sign-in (member)", (await signIn("member")) === 200);
  await go(W + "/contribute-now/?sector=agriculture-dairy", "(function(){var f=document.getElementById('robot-field');return !!document.getElementById('rv-c2') && !!f && !f.hidden})()");
  check("A1 the current form renders on /contribute-now/ (built into robovalley-contribution since 1.7.0), with the sector's robot question", await ev("!!document.getElementById('rv-c2') && !!document.querySelector('#robot-choices select')"));
  await ev("document.querySelector('input[name=\"type\"]').click()");
  await setVal('input[name="title"]', OLD_TITLE);
  await setVal('textarea[name="description"]', `Submitted through the current Contribute form during the end-to-end check ${RUN}.`);
  await ev("document.querySelector('input[name=\"category\"]').click()");
  await sleep(300);
  await ev("document.querySelector('#contribute button[type=\"submit\"]').click()");
  await waitFor("(function(){var m=document.getElementById('message');return !!m && !m.hidden && m.textContent.length>5})()", 15000);
  const oldAfter = Number(sql("SELECT count(*) FROM contributions"));
  check("A2 a submission through the current form is saved by the old API (one new row in contributions)", oldAfter === oldBefore + 1, { oldBefore, oldAfter, msg: await ev("document.getElementById('message').textContent") });
  await shot(join(out, "a-old-form.png"));
  await visitor();
  await go(W + "/share-your-idea/");
  check("A3 switch OFF: the new form's page is private (a visitor gets 404)", await is404());
  await go(W + "/community-ideas/");
  check("A4 switch OFF: Community Ideas is private too", await is404());

  // ---------------------------------------------------------------- S. the sector page: ONE button, the heading's (#103: no field buttons since 1.9.1)
  wp(["option", "update", "rv_e2e_suggested_fields", J([{ id: "inspection-cameras", label: "Inspection cameras", status: "pending" }]), "--format=json"]);
  let info = await sectorPage();
  check("S1 one '+ Contribute to this sector' in the header, visible, through the app's /contribute with the current form and the sector (switch OFF)",
    info.headers === 1 && info.text === "Contribute to this sector" && info.visible && routed(info.href, `${W}/contribute-now/`, "agriculture-dairy"), { headers: info.headers, text: info.text, href: info.href, visible: info.visible });
  check("S2 title on the left, the button on the right of the same heading row, vertically centred on it", info.title && info.head && info.title.right <= info.head.left
    && Math.abs((info.head.top + info.head.bottom) / 2 - (info.title.top + info.title.bottom) / 2) <= 6, { title: info.title, head: info.head });
  check("S3 white with a green border, green bold text, 8px corners", info.style && info.style.border === "rgb(35, 122, 51)" && info.style.bg === "rgb(255, 255, 255)" && info.style.color === "rgb(35, 122, 51)" && info.style.radius === "8px" && Number(info.style.weight) >= 700, info.style);
  // the page's blocks (measured without the field script, which does not mark fields on the website since 1.9.1)
  const ids = info.blocks.map((x) => x.id);
  // Website sector pages: one Contribute button next to the heading only. The bottom button must never return. See #103.
  check("S4 ONE contribute button, the heading's: no field has a button (not the page's fields, not the plugin's field, not the field added by JavaScript after loading) and there is none at the bottom",
    info.headers === 1 && info.visible && info.buttons === 1 && info.named === 1 && info.fieldButtons === 0 && info.inContent === 0 && info.extra.every((x) => x.present && x.buttons === 0),
    { headers: info.headers, buttons: info.buttons, named: info.named, fieldButtons: info.fieldButtons, inContent: info.inContent, extra: info.extra });
  // Website sector pages: one Contribute button next to the heading only. The bottom button must never return. See #103.
  check("S5 no block gets a button: the empty block, the page's own blocks and the plugin's two fields are all on the page, and none has a contribute button",
    info.blocks.length === 6 && info.blocks.filter((x) => x.empty).length === 1 && ["About this sector", "Milking robots", "Drone sprayers", "plugin-weather-station", "js-feed-planner"].every((id) => ids.includes(id))
    && info.blocks.every((x) => x.buttons === 0), info.blocks.map((x) => [x.id, x.empty, x.buttons]));
  const mh = urlOf(info.href);
  // Website sector pages: one Contribute button next to the heading only. The bottom button must never return. See #103.
  check("S6 the heading's button, the page's only one: through the app's /contribute with the form, the sector and the way back to this page; no field",
    !!mh && routed(mh.toString(), `${W}/contribute-now/`, "agriculture-dairy") && mh.searchParams.get("return_to") === SECTOR && !mh.searchParams.has("field"), info.href);
  // Website sector pages: one Contribute button next to the heading only. The bottom button must never return. See #103.
  check("S7 the heading's button never covers a block of the page", info.blocks.length >= 6 && info.blocks.every((x) => !overlap(info.head, x.box)),
    { head: info.head, boxes: info.blocks.map((x) => [x.id, x.box]) });
  check("S8 long addresses wrap (no sideways scrolling); every table sits in its own scroll box", !info.hscroll && info.tables.length >= 2 && info.tables.every((t) => t.wrapped && t.inside)
    && (await ev("Array.from(document.querySelectorAll('.rv-fields-root p')).every(function(p){return p.scrollWidth<=p.clientWidth+1})")), { hscroll: info.hscroll, tables: info.tables });
  await shot(join(out, "s-sector-desktop.png"));
  check("S9 THE heading row: the theme's own title moved into it (inside the theme's header, so its styles still apply), the button after it",
    await ev("(function(){var row=document.querySelector('.entry-header > .rv-sector-headrow');return !!row&&!!row.querySelector('.rv-sector-headrow__text > h1.entry-title')&&row.lastElementChild.matches('.rv-sector-headrow__cta')})()"));
  await viewport(1366, 560); await ev("window.scrollTo(0, 0)"); await sleep(200);
  const about = blockOf(await ev(SECTOR_INFO), "About this sector");
  if (about) { await ev(`window.scrollTo(0, ${about.box.top + 120})`); await sleep(300); }
  const inAbout = blockOf(await ev(SECTOR_INFO), "About this sector"), onScreen = await ev(ON_SCREEN);
  // Website sector pages: one Contribute button next to the heading only. The bottom button must never return. See #103.
  check("S10 nothing sticks to the bottom of the screen: inside the long 'About this sector' block no contribute button is on the screen (the heading's scrolled away with the heading) and none sits in a fixed or sticky box",
    !!inAbout && inAbout.box.height > 560 && inAbout.box.top < 0 && inAbout.box.bottom > 560 && onScreen.inView === 0 && onScreen.pinned === 0 && onScreen.total === 1,
    { block: inAbout ? inAbout.box : null, onScreen });
  await viewport(1366, 900); await ev("window.scrollTo(0, 0)");
  check("S11 a suggested field that is still pending is not on the page", !ids.includes("inspection-cameras"));
  wp(["option", "update", "rv_e2e_suggested_fields", J([{ id: "inspection-cameras", label: "Inspection cameras", status: "approved" }]), "--format=json"]);
  info = await sectorPage();
  const cam = blockOf(info, "inspection-cameras");
  // Website sector pages: one Contribute button next to the heading only. The bottom button must never return. See #103.
  check("S12 once approved, the suggested field appears on the page without a button of its own; the heading's button is still the only one",
    !!cam && cam.buttons === 0 && info.headers === 1 && info.buttons === 1 && info.fieldButtons === 0, { cam, buttons: info.buttons, fieldButtons: info.fieldButtons });
  wp(["option", "update", "rv_contrib_fields_off", "agriculture-dairy/drone-sprayers"]);
  info = await sectorPage();
  const edu = await sectorPage(`${W}/robots-by-sector/education/`);
  // Website sector pages: one Contribute button next to the heading only. The bottom button must never return. See #103.
  check("S13 the administrator's per-field setting cannot bring a field button back: with a field turned off, this sector's page and another sector's page still have only the heading's button",
    info.headers === 1 && info.buttons === 1 && info.fieldButtons === 0 && edu.headers === 1 && edu.buttons === 1 && edu.fieldButtons === 0,
    { agri: [info.headers, info.buttons, info.fieldButtons], edu: [edu.headers, edu.buttons, edu.fieldButtons] });
  wp(["option", "delete", "rv_contrib_fields_off"]);
  wp(["option", "update", "rv_e2e_hostile_css", "1"]);
  info = await sectorPage();
  // Website sector pages: one Contribute button next to the heading only. The bottom button must never return. See #103.
  check("S14 CSS that tries to hide the buttons (display/visibility/opacity, without !important) cannot hide the heading's button, and no field button appears",
    (await ev("!!document.getElementById('rv-e2e-hostile')")) && info.visible && info.headers === 1 && info.buttons === 1 && info.fieldButtons === 0,
    { header: info.visible, headers: info.headers, buttons: info.buttons, fieldButtons: info.fieldButtons });
  wp(["option", "delete", "rv_e2e_hostile_css"]);
  info = await sectorPage();
  await ev("document.querySelectorAll('.rv-contribute-field').forEach(function(w){w.remove()}); var h=document.querySelector('.rv-contribute-btn--header'); h.style.display='none'; h.setAttribute('hidden','');");
  await sleep(700);
  const back = await ev(SECTOR_INFO);
  // Website sector pages: one Contribute button next to the heading only. The bottom button must never return. See #103.
  check("S15 hidden by a script, the heading's button comes straight back, and the repair never brings a field button back",
    back.visible && back.headers === 1 && back.buttons === 1 && back.fieldButtons === 0, { header: back.visible, headers: back.headers, buttons: back.buttons, fieldButtons: back.fieldButtons });
  check("S16 a sector page with its title switched off still has the header button", (await sectorPage(`${W}/robots-by-sector/healthcare/`)).headers === 1 && (await ev(SECTOR_INFO)).visible);
  for (const p of ["/about-us/", "/news/"]) {
    await go(W + p);
    // (the RV Sector Bar in the site's header has its own "+ Contribution" button on every page: not ours, not counted)
    check(`S17 not a sector page or a list of sectors (${p}): no contribute buttons and no button script`, (await ev("Array.from(document.querySelectorAll('.rv-contribute-btn')).filter(function(a){return !a.closest('.rv-sector-bar')}).length === 0 && !document.querySelector('script[src*=\"rv-sector.js\"]')")));
  }
  await viewport(390, 844);
  info = await sectorPage();
  check("S18 phone: the header button is below the title (and its description) at full width", info.head.top >= info.title.bottom - 1 && info.head.width >= info.vw * 0.8, { title: info.title, head: info.head, vw: info.vw });
  // Website sector pages: one Contribute button next to the heading only. The bottom button must never return. See #103.
  check("S19 phone: the heading's button below the title at full width is the only one (no field button, none at the bottom); no sideways scrolling; the wide table scrolls inside its card",
    info.headers === 1 && info.buttons === 1 && info.fieldButtons === 0 && info.head && info.title && info.head.top >= info.title.bottom - 1 && info.head.width >= info.vw * 0.8
    && !info.hscroll && info.tables.length >= 2 && info.tables.every((t) => t.scrolls && t.inside),
    { buttons: info.buttons, fieldButtons: info.fieldButtons, title: info.title, head: info.head, vw: info.vw, hscroll: info.hscroll, tables: info.tables });
  await shot(join(out, "s-sector-mobile.png"));
  await viewport(1366, 900);

  // ---------------------------------------------------------------- H. 1.9.0: EVERY sector heading, both sections, sector lists too
  const listPage = async (url) => { await go(url, "!!document.querySelector('.rv-sector-headrow .rv-contribute-btn--header')"); await sleep(400); return ev(LIST_INFO); };
  const rowOf = (l, t) => l.rows.find((x) => x.heading.indexOf(t) === 0);
  const asked = (row) => { try { const u = new URL(row.href); return { at: u.origin + u.pathname, form: u.searchParams.get("form"), sector: u.searchParams.get("sector"), source: u.searchParams.get("source"), path: u.searchParams.get("resource_path") }; } catch { return {}; } };
  let list = await listPage(`${W}/robots-by-sector/`);
  check("H1 Robots by Sector, the list of sectors: EVERY sector heading has its own visible button (by its name, by its link, marked, a long name); not the page title, not a heading that is no sector, no field buttons",
    list.rows.length === 4 && list.rows.every((x) => x.visible) && !list.titleHasButton && list.fields === 0 && list.others.includes("Why robots?"), { rows: list.rows.map((x) => [x.heading, x.visible]), others: list.others, title: list.titleHasButton, fields: list.fields });
  check("H2 each list button goes through the app's /contribute with the live form, ITS sector and \"Robots by Sector › <name>\"",
    J([asked(rowOf(list, "Agriculture")), asked(rowOf(list, "Robots in schools")).sector, asked(rowOf(list, "Health care")).sector, asked(rowOf(list, "Construction")).sector])
      === J([{ at: `${APP}/contribute`, form: `${W}/contribute-now/`, sector: "agriculture-dairy", source: null, path: "Robots by Sector › Agriculture and Dairy" }, "education", "healthcare", "construction-and-infrastructure"]),
    list.rows.map((x) => asked(x)));
  check("H3 the heading row: heading and grey description on the left, the button on the right, vertically centred",
    list.rows.every((x) => x.text.right <= x.btn.left && Math.abs((x.btn.top + x.btn.bottom) / 2 - (x.text.top + x.text.bottom) / 2) <= 6)
    && rowOf(list, "Agriculture").desc === "Farm and dairy robots: milking, spraying and weeding." && rowOf(list, "Agriculture").descColor !== "rgb(0, 0, 0)",
    list.rows.map((x) => [x.heading, x.text, x.btn, x.descColor]));
  await shot(join(out, "l-robots-list-desktop.png"));
  list = await listPage(`${W}/robovalley-directory/`);
  check("H4 RoboValley Directory, the list of sectors: every sector heading has its button, with source=directory, the app's sector and \"RoboValley Directory › <name>\"",
    list.rows.length === 2 && list.rows.every((x) => x.visible)
    && J(asked(rowOf(list, "Agriculture"))) === J({ at: `${APP}/contribute`, form: `${W}/contribute-now/`, sector: "agriculture-dairy", source: "directory", path: "RoboValley Directory › Agriculture and Dairy" }),
    list.rows.map((x) => asked(x)));
  await shot(join(out, "l-directory-list-desktop.png"));
  info = await sectorPage(`${W}/robovalley-directory/agri-dairy/`);
  const dh = new URL(info.href);
  // Website sector pages: one Contribute button next to the heading only. The bottom button must never return. See #103.
  check("H5 a RoboValley Directory sector page: the heading row's ONE button, with source=directory and the app's sector (agriculture-dairy, by its name); no field button and none at the bottom",
    info.headers === 1 && info.visible && info.buttons === 1 && info.fieldButtons === 0 && info.inContent === 0
    && dh.searchParams.get("source") === "directory" && dh.searchParams.get("sector") === "agriculture-dairy",
    { header: info.href, buttons: info.buttons, fieldButtons: info.fieldButtons, inContent: info.inContent });
  await shot(join(out, "l-directory-sector-desktop.png"));
  // a sector published later: its page and its heading on the list get their buttons at once, with no code and no setting
  const before = wp(["post", "list", "--post_type=page", "--name=robots-by-sector", "--field=post_content"]);
  const parentId = wp(["post", "list", "--post_type=page", "--name=robots-by-sector", "--field=ID"]).trim();
  const newId = wp(["post", "create", "--post_type=page", "--post_status=publish", "--post_title=Space Robotics", "--post_name=space-robotics", `--post_parent=${parentId}`, "--post_content=<section><h2>Rovers</h2><p>Robots on other planets.</p></section>", "--porcelain"]).trim().split("\n").pop();
  try {
    wp(["post", "update", parentId, `--post_content=${before.trim()}<h2>Space Robotics</h2><p>Robots in orbit and on other planets.</p>`]);
    list = await listPage(`${W}/robots-by-sector/`);
    info = await go(`${W}/robots-by-sector/space-robotics/`, "!!document.querySelector('.rv-contribute-btn--header')").then(() => ev(SECTOR_INFO));
    // Website sector pages: one Contribute button next to the heading only. The bottom button must never return. See #103.
    check("H6 a sector published later: its heading on the list and its own page get their buttons by themselves (sector space-robotics); its page has only the heading's button",
      asked(rowOf(list, "Space Robotics")).sector === "space-robotics" && info.headers === 1 && urlOf(info.href)?.searchParams.get("sector") === "space-robotics" && info.buttons === 1 && info.fieldButtons === 0,
      { row: rowOf(list, "Space Robotics"), header: info.href, buttons: info.buttons, fieldButtons: info.fieldButtons });
  } finally {
    wp(["post", "delete", newId, "--force"]);
    wp(["post", "update", parentId, `--post_content=${before.trim()}`]);
  }
  await viewport(390, 844);
  list = await listPage(`${W}/robots-by-sector/`);
  check("H7 phone: every list button below its heading and description at full width; the long name wraps; no sideways scrolling",
    list.rows.every((x) => x.btn.top >= x.text.bottom - 1 && x.btn.width >= list.vw * 0.8) && rowOf(list, "Construction").head.height > 40 && !list.hscroll,
    { rows: list.rows.map((x) => [x.heading.slice(0, 20), x.text, x.btn]), vw: list.vw, hscroll: list.hscroll });
  await shot(join(out, "l-robots-list-mobile.png"));
  list = await listPage(`${W}/robovalley-directory/`);
  await shot(join(out, "l-directory-list-mobile.png"));
  await viewport(1366, 900);
  // the RV Sector Bar (when the rig installed it): "+ Suggest a field" in each tab goes through the app like every contribute button
  await go(SECTOR);
  const bar = await ev("(function(){var g=function(k){var a=document.querySelector('.rv-sector-bar .rv-group[data-group=\"'+k+'\"] a.rv-suggest');return a?a.getAttribute('href'):null};return document.querySelector('.rv-sector-bar')?{robots:g('robots'),directory:g('directory')}:null})()");
  if (bar) {
    const sr = new URL(bar.robots), sd = new URL(bar.directory);
    check("H8 the sector bar's \"+ Suggest a field\" (both tabs): the app's /contribute, kind=Suggestion, the page's sector; source=directory in the Directory tab",
      sr.origin + sr.pathname === `${APP}/contribute` && sr.searchParams.get("kind") === "Suggestion" && sr.searchParams.get("sector") === "agriculture-dairy" && !sr.searchParams.get("source")
      && sd.searchParams.get("kind") === "Suggestion" && sd.searchParams.get("source") === "directory" && sr.searchParams.get("form") === `${W}/contribute-now/`, bar);
  } else console.log("SKIP H8 the RV Sector Bar is not installed on this site (rig.mjs wp-up with RV_SECTOR_BAR_ZIP)");

  // ---------------------------------------------------------------- R. every contribute button routes by role (the app decides on its server)
  check("app sign-in (admin)", (await signIn("admin")) === 200);
  info = await sectorPage();
  let at = await land(info.href);
  check("R1 administrator: the header button opens Admin > Moderation on that sector", at === `${APP}/admin/moderation?sector=agriculture-dairy`
    && (await waitFor("/Contributors for Agriculture/.test(document.body.innerText)", 15000)), at);
  info = await sectorPage();
  const fieldLink = urlOf(info.href); // an older link that still names a field: the heading's address with field=
  if (fieldLink) fieldLink.searchParams.set("field", "milking-robots");
  at = fieldLink ? await land(fieldLink.toString()) : "(no heading button)";
  // Website sector pages: one Contribute button next to the heading only. The bottom button must never return. See #103.
  check("R2 administrator: no field button on the sector page (the heading's is the only one); an older link that still names a field opens Moderation on that sector with that field chosen in the Field filter",
    info.buttons === 1 && info.fieldButtons === 0 && at === `${APP}/admin/moderation?sector=agriculture-dairy&field=milking-robots`
    && (await waitFor("(document.querySelector('select[data-f=\"field\"]')||{}).value === 'milking-robots'", 15000)), { at, buttons: info.buttons, fieldButtons: info.fieldButtons });
  list = await listPage(`${W}/robots-by-sector/`);
  at = await land(rowOf(list, "Robots in schools").href);
  check("R2b administrator: a list page's sector button opens Moderation on that sector", at === `${APP}/admin/moderation?sector=education`, at);
  // the member's form page opened directly (an old link): the panel and the page's heading never show; the whole page goes to Moderation
  const watch = await send("Page.addScriptToEvaluateOnNewDocument", { source: PANEL_WATCH(W) });
  try {
    at = await land(`${W}/contribute-now/?sector=agriculture-dairy`);
    check("R7 administrator opening the member form's page directly: lands on Moderation on that sector; the panel and its heading never appeared", at === `${APP}/admin/moderation?sector=agriculture-dairy` && !String(await ev("window.name")).startsWith("rv-panel-seen"), { at, seen: await ev("window.name") });
  } finally {
    await send("Page.removeScriptToEvaluateOnNewDocument", { identifier: watch.result.identifier });
  }
  check("app sign-in (moderator)", (await signIn("mod")) === 200);
  info = await sectorPage();
  at = await land(info.href);
  check("R3 moderator: the header button opens Moderation on that sector", at === `${APP}/admin/moderation?sector=agriculture-dairy`, at);
  check("app sign-in (member)", (await signIn("member")) === 200);
  info = await sectorPage();
  at = await land(info.href);
  check("R4 member: the header button opens the current form with the sector, as before", at.startsWith(`${W}/contribute-now/?sector=agriculture-dairy`)
    && (await waitFor("!!document.getElementById('rv-c2')", 15000)), at);
  await visitor();
  info = await sectorPage();
  at = await land(info.href);
  check("R5 signed out: the header button opens the sign-in page, which keeps the way back to /contribute", at.startsWith(`${APP}/login?returnTo=${encodeURIComponent("/contribute?")}`), at);
  await setVal("#login-email", WHO.admin.email); await setVal("#login-password", pw.admin);
  await click('button[type="submit"]');
  await waitFor(`location.href === ${J(`${APP}/admin/moderation?sector=agriculture-dairy`)}`, 25000);
  check("R6 ... and after signing in as an administrator: Moderation on that sector (routed by role)", (await ev("location.href")) === `${APP}/admin/moderation?sector=agriculture-dairy`, await ev("location.href"));

  // ---------------------------------------------------------------- B. switch ON
  wp(["option", "update", "rv_contrib_switch_over", "1"]);
  const h = await head(W + "/contribute-now/?sector=agriculture-dairy");
  check("B1 switch ON: /contribute-now/?sector=... answers 301 to /share-your-idea/?sector=... and is never cached", h.status === 301 && h.location === `${W}/share-your-idea/?sector=agriculture-dairy` && /no-store/.test(h.cache || ""), h);
  check("B2 nothing else redirects (the sector page answers 200)", (await head(SECTOR)).status === 200);
  info = await sectorPage();
  const v2btn = await ev("(function(){var a=document.querySelector('.rv-c2-sector-btn');return a?a.getAttribute('href'):null})()");
  check("B3 the current form's own sector button (hidden under ours) also goes through the app, with the new form", routed(v2btn, `${W}/share-your-idea/`, "agriculture-dairy"), v2btn);
  // Website sector pages: one Contribute button next to the heading only. The bottom button must never return. See #103.
  check("B4 switch ON: the heading's ONE button goes through the app with Share Your Idea and the sector; no field button and none at the bottom",
    routed(info.href, `${W}/share-your-idea/`, "agriculture-dairy") && info.headers === 1 && info.buttons === 1 && info.fieldButtons === 0,
    { header: info.href, buttons: info.buttons, fieldButtons: info.fieldButtons });
  await go(W + "/community-ideas/", "!!document.querySelector('.rv-site-head')");
  check("B5 switch ON: both pages are public", !(await is404()) && /RoboValley – Community Ideas/.test(await text()));
  // signed out: the button, the app's sign-in page, and then (routed as a member) the form with everything filled in
  await visitor();
  info = await sectorPage();
  at = info.href ? await land(info.href) : "(no heading button)";
  const wayBack = at.startsWith(`${APP}/login?`) ? new URL(at).searchParams.get("returnTo") || "" : "";
  const backTo = urlOf(`${APP}${wayBack}`);
  // Website sector pages: one Contribute button next to the heading only. The bottom button must never return. See #103.
  check("B6 signed out: the heading's button opens the app's sign-in page; the way back is /contribute with the form and the sector (no field)",
    routed(`${APP}${wayBack}`, `${W}/share-your-idea/`, "agriculture-dairy") && !!backTo && !backTo.searchParams.has("field") && (await waitFor("!!document.querySelector('#login-email')", 15000)), at);
  await setVal("#login-email", WHO.member.email); await setVal("#login-password", pw.member);
  await click('button[type="submit"]');
  await waitFor(`location.href.indexOf(${J(`${W}/share-your-idea/`)}) === 0 && !!document.querySelector('#rv-f-title')`, 25000);
  const came = await ev("(function(){function v(s){var e=document.querySelector(s);return e?(e.type==='checkbox'?e.checked:e.value):null}return {href:location.href,sector:v('#rv-f-sector'),robot:v('#rv-f-robot'),refers:v('input[name=\"rv-refers\"]'),path:v('#rv-f-rpath')}})()");
  // Website sector pages: one Contribute button next to the heading only. The bottom button must never return. See #103.
  check("B7 after signing in the visitor is back on the form with the sector chosen (sector preselection kept); the heading's button names no field, so no robot type is chosen for them, 'refers' is not ticked and the resource path is empty",
    came.sector === "agriculture-dairy" && came.robot === "not-sure" && came.refers === false && came.path === "", came);

  // ---------------------------------------------------------------- C. a member shares an idea on WordPress
  check("app sign-in (member)", (await signIn("member")) === 200);
  await go(W + "/share-your-idea/?sector=agriculture-dairy", "!!document.querySelector('#rv-f-title')");
  const form = await ev("({name:document.querySelector('#rv-f-name').value,nameRo:document.querySelector('#rv-f-name').readOnly,type:document.querySelector('#rv-f-type').value,sector:document.querySelector('#rv-f-sector').value,robots:Array.from(document.querySelectorAll('#rv-f-robot option')).map(function(o){return o.textContent})})");
  check("C1 name and type come from the profile, read-only; ?sector= preselects the sector; the robot list follows it", form.nameRo && form.name.length > 0 && form.type.length > 0 && form.sector === "agriculture-dairy" && form.robots.includes("Milking robots"), form);
  await setVal("#rv-f-title", SENT_TITLE);
  await setVal("#rv-f-desc", "A camera on the milking robot spots a limping or tired cow and sends the farmer a text message straight away.");
  await ev("document.querySelector('input[name=\"rv-cat\"][value=\"Robotics\"]').click()");
  await setVal("#rv-f-robot", "milking-robots");
  const fileObj = await send("Runtime.evaluate", { expression: "document.querySelector('#rv-f-file')" });
  await send("DOM.setFileInputFiles", { files: [PNG], objectId: fileObj.result.result.objectId });
  await ev("document.querySelector('.rv-form button[type=\"submit\"]').click()");
  await waitFor("!!document.querySelector('.rv-n-ok, .rv-n-err')", 15000);
  const ok = await ev("(document.querySelector('.rv-n-ok')||{}).textContent || (document.querySelector('.rv-n-err')||{}).textContent");
  const code = (ok.match(/RV-\d+/) || [])[0];
  check("C2 submitted: 'Thank you! Your new idea RV-xxxx has been submitted for review. It is not public ...'", /^Thank you! Your new idea RV-\d+ has been submitted for review\. It is not public until an Admin publishes it\.$/.test(ok), ok);
  const id = Number(String(code).replace("RV-", ""));
  check("C3 saved as Submitted with the PNG (type read from the file) and one history line", sql(`SELECT status FROM cw_contributions WHERE id = ${id}`) === "submitted" && sql(`SELECT mime FROM cw_contribution_attachments WHERE contribution_id = ${id}`) === "image/png" && sql(`SELECT count(*) FROM cw_contribution_history WHERE contribution_id = ${id}`) === "1");
  await shot(join(out, "c-form-sent.png"));

  // ---------------------------------------------------------------- D. the moderator (admin portal)
  check("app sign-in (moderator)", (await signIn("mod")) === 200);
  await go(APP + "/admin/workspace", "!!document.querySelector('tr[data-row]')"); // the old address opens Moderation (the Workspace is merged in)
  check("D0 /admin/workspace opens Moderation", (await ev("location.pathname")) === "/admin/moderation");
  await go(APP + "/admin/moderation?sector=agriculture-dairy", "!!document.querySelector('tr[data-row]')");
  check("D1 Moderation lists the idea in its sector, in ONE table with the current form's items", (await rowText(code)).includes("Share Your Idea") && (await ev("Array.from(document.querySelectorAll('tr[data-row]')).some(function(r){return r.textContent.indexOf('Current form')>-1})")) === true);
  await rowAct(code, "edit");
  await waitFor(`!!document.querySelector(${J(D("#cw-m-title"))})`);
  check("D2 Edit & approve opens the review in a side drawer; opening it moves the idea to Under Moderator Review", (await badge()) === "Under Moderator Review");
  await setVal(D("#cw-m-title"), PUB_TITLE);
  check("D3a the drawer shows the change against the original while typing", (await ev(`!!document.querySelector(${J(D("[data-livediff] ins"))})`)) === true);
  await shot(join(out, "d-edit-approve.png"));
  const lastToast = () => ev("(Array.from(document.querySelectorAll('.rv-pp-toast')).pop()||{}).textContent||''");
  await click(D('[data-act="send"]')); // the drawer's main button: "Approve" (migration 030: approving is its own step)
  await untilSql(`SELECT status FROM cw_contributions WHERE id = ${id}`, "approved");
  check("D3 Approve (its own step, migration 030): Approved by Moderator, who and when are stored, a toast says so, still not public",
    sql(`SELECT status FROM cw_contributions WHERE id = ${id}`) === "approved" && sql(`SELECT approved_by IS NOT NULL AND approved_at IS NOT NULL FROM cw_contributions WHERE id = ${id}`) === "t"
    && /^Approved: /.test(await lastToast()) && sql(`SELECT count(*) FROM cw_public_contributions WHERE contribution_id = ${id}`) === "0");
  await waitFor(`!!document.querySelector('tr[data-row="w-${id}"] [data-act="send"]')`);
  await shot(join(out, "d-moderation-approved.png"), { full: true });
  await rowAct(code, "send");
  await untilSql(`SELECT status FROM cw_contributions WHERE id = ${id}`, "pending");
  check("D4 Send publish request to Admin: Pending Admin Approval, a toast says so, still not public",
    sql(`SELECT status FROM cw_contributions WHERE id = ${id}`) === "pending" && sql(`SELECT publish_requested_at IS NOT NULL FROM cw_contributions WHERE id = ${id}`) === "t"
    && /Publishing request sent to an Admin/.test(await lastToast()) && sql(`SELECT count(*) FROM cw_public_contributions WHERE contribution_id = ${id}`) === "0");
  check("D5 the Audit Log has the approval and the request (migration 030)",
    sql(`SELECT string_agg(action, ',' ORDER BY id) FROM audit_log WHERE target_type = 'idea' AND target_id = ${id}`) === "approve,send_request");
  await shot(join(out, "d-moderation.png"), { full: true });

  // ---------------------------------------------------------------- E. the admin: preview, then publish
  check("app sign-in (admin)", (await signIn("admin")) === 200);
  await go(APP + "/admin/approvals", "!!document.querySelector('tr[data-row]')");
  check("E0 Publish Requests (the Approval Dashboard merged in) lists the request with who approved it", (await rowText(code)).includes(USERS.mod.name));
  await rowAct(code, "details");
  await waitFor(`!!document.querySelector(${J(D('[data-act="publish"]'))})`);
  check("E1 the word diff shows the Moderator's change; Publish is disabled until the preview", (await ev(`document.querySelector(${J(D(".cw-diff ins"))}) !== null`)) && (await ev(`document.querySelector(${J(D('[data-act="publish"]'))}).disabled`)));
  await click(D('[data-act="preview"]'));
  await waitFor("!!document.querySelector('.cw-modal iframe')");
  const src = await ev("document.querySelector('.cw-modal iframe').srcdoc");
  check("E2 the Publish Preview shows the shared card with the approved title, and nothing internal", src.includes("PREVIEW ONLY") && src.includes(PUB_TITLE) && !src.includes(WHO.member.email));
  await click('.cw-modal [data-x="done"]');
  check("E3 after the preview, Publish is enabled", !(await ev(`document.querySelector(${J(D('[data-act="publish"]'))}).disabled`)));
  await click(D('[data-act="publish"]'));
  await waitFor(drawerIs("Published"), 20000);
  check("E4 Published, and verified in its section", /Published successfully on .+\. Verified on the public website in the Agriculture & Dairy section\./.test(await text()));
  await shot(join(out, "e-published.png"), { full: true });

  // ---------------------------------------------------------------- F. the public page
  await visitor();
  await go(W + "/community-ideas/", "!!document.querySelector('.rv-sector')");
  const site = await text();
  check("F1 Community Ideas shows the card under its sector, with the first name and type", site.includes("Agriculture & Dairy") && site.includes(PUB_TITLE) && /Idea by \S+ \(.+\)/.test(site), site.slice(0, 300));
  await shot(join(out, "f-community-ideas.png"), { full: true });

  // ---------------------------------------------------------------- J. Unpublish (Admin only), then publish again
  check("app sign-in (admin)", (await signIn("admin")) === 200);
  await go(APP + "/admin/approvals", "!!document.querySelector('[data-tab]')");
  await click('[data-tab="published"]');
  await rowAct(code, "details");
  await waitFor(`!!document.querySelector(${J(D('[data-act="unpublish"]'))})`);
  await click(D('[data-act="unpublish"]'));
  await answerDialog();
  await waitFor(drawerIs("Unpublished"), 15000);
  check("J1 Unpublish (after a confirmation): status Unpublished, and the card is gone from the public table in the same step",
    sql(`SELECT status FROM cw_contributions WHERE id = ${id}`) === "unpublished" && sql(`SELECT count(*) FROM cw_public_contributions WHERE contribution_id = ${id}`) === "0");
  await visitor();
  await go(W + "/community-ideas/");
  check("J2 Community Ideas no longer shows it", !(await text()).includes(PUB_TITLE));
  check("app sign-in (admin)", (await signIn("admin")) === 200);
  await go(APP + "/admin/approvals", "!!document.querySelector('[data-tab]')");
  await click('[data-tab="unpublished"]');
  await rowAct(code, "details");
  await waitFor(`!!document.querySelector(${J(D('[data-act="preview"]'))})`);
  check("J3 publishing it again needs a new preview first", await ev(`document.querySelector(${J(D('[data-act="publish"]'))}).disabled`));
  await click(D('[data-act="preview"]')); await waitFor("!!document.querySelector('.cw-modal')"); await click('.cw-modal [data-x="done"]');
  await click(D('[data-act="publish"]'));
  await waitFor(drawerIs("Published"), 20000);
  check("J4 published again: exactly one card", sql(`SELECT status FROM cw_contributions WHERE id = ${id}`) === "published" && sql(`SELECT count(*) FROM cw_public_contributions WHERE contribution_id = ${id}`) === "1");

  // ---------------------------------------------------------------- G. a failed publish, then a retry (exactly one card each)
  check("app sign-in (member)", (await signIn("member")) === 200);
  await go(W + "/share-your-idea/", "!!document.querySelector('#rv-f-title')");
  const newIdea = (title, extra = {}) => ev(`(function(){var fd=new FormData();fd.append('data',JSON.stringify(${J({ kind: "New idea", refers: false, title, description: "Made up for the end-to-end check, long enough to pass.", sector: "agriculture-dairy", robotType: "not-sure", categories: ["Robotics"], suitableFor: [], learningPath: "", references: [], resource: {}, ...extra })}));return fetch('${APP}/api/cw/contributions',{method:'POST',credentials:'include',body:fd}).then(function(r){return r.json().then(function(j){j.status=r.status;return j})})})()`);
  const second = await newIdea(`Solar weeding robot for small farms ${RUN}`), id2 = second.id;
  if (!id2) throw new Error("the second idea was not accepted: " + J(second));
  check("app sign-in (moderator)", (await signIn("mod")) === 200);
  await go(APP + "/admin/moderation?sector=agriculture-dairy", "!!document.querySelector('tr[data-row]')");
  const sendReq = (n) => ev(`fetch('/api/cw/review/${n}').then(function(r){return r.json()}).then(function(d){var it=d.item;return fetch('/api/cw/review/${n}',{method:'POST',headers:{'content-type':'application/json'},body:JSON.stringify({action:'send_request',rowVersion:it.rowVersion,proposed:it.proposed,notes:''})}).then(function(r){return r.status})})`);
  check("G1 a second idea is sent to Admin", (await sendReq(id2)) === 200);
  check("app sign-in (admin)", (await signIn("admin")) === 200);
  await go(APP + "/admin/approvals", "!!document.querySelector('tr[data-row]')");
  await rowAct(`RV-${id2}`, "preview"); // the row's own publish preview: Publish, Send back to moderator, Reject
  await waitFor("!!document.querySelector('.cw-modal [data-pv-act]')");
  check("G0 a request's \"Open publish preview\" shows the card with Publish, Send back to moderator and Reject",
    J(await ev("Array.from(document.querySelectorAll('.cw-modal [data-pv-act]')).map(function(b){return b.textContent})")) === J(["Publish", "Send back to moderator", "Reject"]));
  await click('.cw-modal [data-x="close"]');
  await rowAct(`RV-${id2}`, "details");
  await waitFor(`!!document.querySelector(${J(D('[data-act="preview"]'))})`);
  await click(D('[data-act="preview"]')); await waitFor("!!document.querySelector('.cw-modal')"); await click('.cw-modal [data-x="done"]');
  const pubBefore = Number(sql("SELECT count(*) FROM cw_public_contributions"));
  sql("ALTER TABLE cw_public_contributions RENAME TO cw_public_contributions_offline");
  let failedText = "";
  try {
    await click(D('[data-act="publish"]'));
    await waitFor(drawerIs("Publication Failed"), 20000);
    failedText = String(await ev("document.querySelector('.rv-pp-drawer').innerText")).replace(/\s+/g, " ");
  } finally {
    sql("ALTER TABLE cw_public_contributions_offline RENAME TO cw_public_contributions"); // always back, whatever happened
  }
  check("G2 the public table is unreachable: Publication Failed, a plain message, safe-retry note, Retry Publish offered",
    failedText.includes("Publication failed: The public website could not be updated. Nothing was changed on the public website. You can safely retry; it will not create a duplicate.") && (failedText.match(/Nothing was changed/g) || []).length === 1 && (await ev("document.querySelector('[data-act=\"publish\"]').textContent")) === "Retry Publish", failedText.slice(0, 400));
  check("G3 the public website is unchanged (no card added or lost)", Number(sql("SELECT count(*) FROM cw_public_contributions")) === pubBefore && sql(`SELECT count(*) FROM cw_public_contributions WHERE contribution_id = ${id2}`) === "0");
  await click(D('[data-act="publish"]'));
  await waitFor(drawerIs("Published"), 20000);
  check("G4 Retry Publish succeeds; exactly one card for the idea", Number(sql("SELECT count(*) FROM cw_public_contributions")) === pubBefore + 1 && sql(`SELECT count(*) FROM cw_public_contributions WHERE contribution_id = ${id2}`) === "1");
  check("G5 history: attempt 1 failed, attempt 2 published", /Publication FAILED: The public website could not be updated/.test(sql(`SELECT string_agg(text, ' | ' ORDER BY id) FROM cw_contribution_history WHERE contribution_id = ${id2}`)) && sql(`SELECT publish_attempts FROM cw_contributions WHERE id = ${id2}`) === "2");

  // ---------------------------------------------------------------- K. a Moderator declines; the Admin sees who, why and when, and reopens it
  check("app sign-in (member)", (await signIn("member")) === 200);
  await go(W + "/share-your-idea/", "!!document.querySelector('#rv-f-title')");
  const third = await newIdea(`Robot that counts eggs ${RUN}`), id3 = third.id;
  if (!id3) throw new Error("the third idea was not accepted: " + J(third));
  check("app sign-in (moderator)", (await signIn("mod")) === 200);
  await go(APP + "/admin/moderation?sector=agriculture-dairy", "!!document.querySelector('tr[data-row]')");
  await rowAct(`RV-${id3}`, "reject"); // Reject from the table: a reason is required
  await answerDialog("Already covered by the poultry robots idea.");
  await untilSql(`SELECT status FROM cw_contributions WHERE id = ${id3}`, "rejected");
  check("K1 the Moderator declines with a reason: Rejected, the reason kept as feedback", sql(`SELECT status FROM cw_contributions WHERE id = ${id3}`) === "rejected" && sql(`SELECT count(*) FROM cw_contribution_feedback WHERE contribution_id = ${id3} AND type = 'decline'`) === "1");
  check("app sign-in (admin)", (await signIn("admin")) === 200);
  await go(APP + "/admin/approvals", "!!document.querySelector('[data-tab]')");
  await click('[data-tab="rejected"]');
  const row = await rowText(`RV-${id3}`);
  check("K2 the Admin's Rejected tab shows who declined it (Moderator) and when", row.includes(`Declined by ${USERS.mod.name} (Moderator)`) && /\d{4}, \d{1,2}:\d{2} [ap]m/.test(row), row);
  await rowAct(`RV-${id3}`, "details");
  await waitFor(`!!document.querySelector(${J(D('[data-act="reopen"]'))})`);
  check("K3 ...and why", String(await ev("document.querySelector('.rv-pp-drawer').innerText")).includes("Already covered by the poultry robots idea."));
  await click(D('[data-act="reopen"]'));
  await answerDialog("Different enough: it counts eggs, not birds.");
  await waitFor(drawerIs("Under Moderator Review"), 15000);
  check("K4 Reopen (reason required): back to the Moderator, Under Moderator Review, the reason recorded", sql(`SELECT status FROM cw_contributions WHERE id = ${id3}`) === "under_review" && sql(`SELECT count(*) FROM cw_contribution_feedback WHERE contribution_id = ${id3} AND type = 'reopen'`) === "1");

  // ---------------------------------------------------------------- L. Earn (18+) is never offered to someone under 18
  check("app sign-in (member under 18)", (await signIn("minor")) === 200);
  await go(W + "/share-your-idea/", "!!document.querySelector('#rv-f-title')");
  const paths = await ev("Array.from(document.querySelectorAll('input[name=\"rv-path\"]')).map(function(i){return i.value})");
  check("L1 the form does not offer the Earn (18+) path to a learner under 18", Array.isArray(paths) && paths.length > 0 && !paths.includes("Earn (18+)"), paths);
  const earn = await newIdea("Robot repair job for teens", { learningPath: "Earn (18+)" });
  check("L2 and the app refuses it if it is sent anyway", earn.status === 400 && /18 and above/.test(J(earn)), earn);
  const minorIdea = await newIdea(`Line-following robot kit for my school ${RUN}`, { learningPath: "Make" });
  check("L3 the same learner's idea with another path is accepted", minorIdea.status === 201 || minorIdea.status === 200, minorIdea);
  check("app sign-in (member)", (await signIn("member")) === 200);
  await go(W + "/share-your-idea/", "!!document.querySelector('#rv-f-title')");
  check("L4 an adult is offered Earn (18+)", (await ev("Array.from(document.querySelectorAll('input[name=\"rv-path\"]')).map(function(i){return i.value})")).includes("Earn (18+)"));

  // ---------------------------------------------------------------- M. the Member portal: Sectors and My Contributions
  await go(APP + "/dashboard/sectors", "!!document.querySelector('[data-sector]')");
  check("M1 Sectors (Member portal): the sector grid (a button card for each sector) and the selected sector's panel, the nav item highlighted",
    (await ev("document.querySelectorAll('.rv-sg button.rv-sg-card[data-sector]').length")) >= 3 && (await ev("!!document.querySelector('.rv-pp-panel .rv-contribute-btn--header')")) === true && (await navCurrent()).includes("Sectors"));
  await go(APP + "/dashboard/sectors/agriculture-dairy", "!!document.querySelector('.rv-contribute-btn--header')");
  await sleep(300);
  const portal = await ev(`(function(){var h=document.querySelector('.rv-contribute-btn--header');return {header:document.querySelectorAll('.rv-contribute-btn--header').length,
    all:document.querySelectorAll('.rv-contribute-btn').length,fieldButtons:document.querySelectorAll('.rv-contribute-btn--field, .rv-contribute-field').length,
    named:Array.from(document.querySelectorAll('a,button')).filter(function(a){return a.offsetWidth>0&&/contribute to this sector/i.test(a.textContent)}).length,
    cards:document.querySelectorAll('.rv-sector-card[data-rv-field]').length,href:h?h.getAttribute('href'):null};})()`);
  const portalHref = portal.href ? new URL(portal.href, APP) : null;
  // App sector pages (/dashboard/sectors/<sector>): one Contribute button next to the heading only, as on the website. The bottom button
  // must never return. See #103 (the owner's decision for the app of 02-12-2026).
  check("M2 a sector's page in the Member portal: ONE contribute button, the heading's, with the sector filled in; every field card is there without a button and there is none at the bottom",
    portal.header === 1 && portal.all === 1 && portal.named === 1 && portal.fieldButtons === 0 && portal.cards >= 3
    && !!portalHref && portalHref.searchParams.get("sector") === "agriculture-dairy" && !portalHref.searchParams.has("field"), portal);
  await shot(join(out, "m-member-sector-desktop.png"));
  await go(APP + "/my-contributions", "!!document.querySelector('table, [data-empty]')");
  const mine = { text: await text(), current: await navCurrent() };
  check("M3 My Contributions: only the member's own items, ideas and current-form ones, with the status; the nav item highlighted",
    mine.text.includes(code) && mine.text.includes(OLD_TITLE) && !mine.text.includes(`Line-following robot kit for my school ${RUN}`) && mine.current.includes("My Contributions"), mine.text.slice(0, 400));
  await shot(join(out, "m-my-contributions-desktop.png"));
  await viewport(390, 844);
  await go(APP + "/dashboard/sectors/agriculture-dairy", "!!document.querySelector('.rv-contribute-btn--header')");
  await shot(join(out, "m-member-sector-mobile.png"));
  await go(APP + "/my-contributions", "!!document.querySelector('table, [data-empty]')");
  await shot(join(out, "m-my-contributions-mobile.png"));
  await viewport(1366, 900);
  // the Member portal follows the device's light or dark setting: every text stays readable in both (WCAG AA, 4.5:1)
  const readable = {};
  for (const mode of ["light", "dark"]) {
    await scheme(mode);
    await go(APP + "/dashboard/sectors/agriculture-dairy", "!!document.querySelector('.rv-sector-card')");
    readable[`sector-${mode}`] = await ev(CONTRAST(".rv-sector-card > h2, .rv-sector-card p, .rv-sector-suggest span, .rv-sector-suggest__link"));
    if (mode === "dark") await shot(join(out, "m-member-sector-dark.png"));
    await go(APP + "/dashboard/sectors", "!!document.querySelector('.rv-sg-card')");
    readable[`grid-${mode}`] = await ev(CONTRAST(".rv-sg-name, .rv-sg-meta, .rv-pp-title, .rv-pp-desc, .rv-pp-panel__title, .rv-pp-fieldcard__name, .rv-pp-section-title"));
    if (mode === "dark") await shot(join(out, "m-member-sectors-dark.png"));
    await go(APP + "/my-contributions", "!!document.querySelector('.rv-pp-table, .rv-pp-empty, .cw-notice')");
    await ev("(function(){var b=document.querySelector('.rv-pp-table [data-view]');if(b)b.click();return true})()"); await sleep(300); // open one row's details
    readable[`mine-${mode}`] = await ev(CONTRAST(".rv-pp-table td b, .rv-pp-table td .rv-pp-sub, .rv-pp-note, .rv-mine-detail td p, .rv-pp-title"));
    if (mode === "dark") await shot(join(out, "m-my-contributions-dark.png"));
  }
  await scheme("light");
  check("M4 the Sectors pages and My Contributions are readable in the light and the dark theme (every text at least 4.5:1)", Object.values(readable).every((x) => x >= 4.5), readable);

  // ---------------------------------------------------------------- N. the reviewer screens use the same sector header
  check("app sign-in (moderator)", (await signIn("mod")) === 200);
  await go(APP + "/admin/moderation/sector/agriculture-dairy", "!!document.querySelector('.rv-pp-panel__head .rv-contribute-btn--header')"); // the old address: that sector's panel
  check("N1 Moderation by sector: the sector's panel has its header row with the button", (await ev("document.querySelectorAll('.rv-pp-panel__head .rv-contribute-btn--header').length")) === 1 && (await ev("location.search")) === "?sector=agriculture-dairy");
  await shot(join(out, "n-moderator-sector-desktop.png"));
  check("app sign-in (admin)", (await signIn("admin")) === 200);
  await go(APP + "/admin/sector-forms/agriculture-dairy", "!!document.querySelector('.rv-sector-headbar .rv-contribute-btn--header')");
  check("N2 Sector Forms: the same sector header with its button", (await ev("document.querySelectorAll('.rv-sector-headbar .rv-contribute-btn--header').length")) === 1);
  await shot(join(out, "n-admin-sector-forms-desktop.png"));

  // ---------------------------------------------------------------- H. switch OFF again: exactly today's behaviour
  wp(["option", "update", "rv_contrib_switch_over", "0"]);
  check("H1 switch OFF: /contribute-now/ answers 200 again (no redirect)", (await head(W + "/contribute-now/?sector=agriculture-dairy")).status === 200);
  await visitor();
  info = await sectorPage();
  const v2back = await ev("(function(){var a=document.querySelector('.rv-c2-sector-btn');return a?a.getAttribute('href'):null})()");
  check("H2 the sector buttons carry the current form again (through the app)", routed(v2back, `${W}/contribute-now/`, "agriculture-dairy") && routed(info.href, `${W}/contribute-now/`, "agriculture-dairy"), { v2back, header: info.href });
  await go(W + "/share-your-idea/");
  check("H3 the new pages are private again", await is404());
  check("app sign-in (member)", (await signIn("member")) === 200);
  await go(W + "/contribute-now/", "!!document.getElementById('rv-c2')");
  check("H4 the current form renders again", await ev("!!document.getElementById('rv-c2')"));

  const errs = b.errors.filter((e) => !/favicon|ERR_NAME|ERR_INTERNET|ERR_FAILED|Failed to load resource|404|gate-check/.test(e));
  check("no console errors", errs.length === 0, errs.slice(0, 5));
} catch (e) {
  fail++; console.log("FAIL crashed: " + String((e && e.stack) || e).slice(0, 600));
} finally {
  console.log(`e2e: ${pass} passed, ${fail} failed (screenshots in ${out})`);
  b.close();
  process.exitCode = fail ? 1 : 0;
}
