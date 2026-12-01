// Contribution workflow: THE shared sector page component (one copy). The heading and its grey description on the left and
// "+ Contribute to this sector" on the right, vertically centred (below at full width on phones); the content in white rounded cards
// in the left column; a "Contribute to this sector" button on every field (fields.js) where the page asks for it. Used by:
//   * the website: the plugin's sector script (sector-buttons.php loads it on every sector page of Robots by Sector and of the
//     RoboValley Directory, and on the pages that list their sectors) puts the heading row on the theme's page title, or on every
//     sector's heading of a list page, and keeps it there (startSectorPage). Since plugin 1.9.1 it adds NO field buttons there
//     (fieldButtons: false): a sector page has one "Contribute to this sector", next to its heading;
//   * the app: the Member portals' Sectors pages, Moderation by sector and Sector forms render the SAME html on the server
//     (sectorPageHtml / sectorHeaderHtml) and start the same field buttons in the browser;
//   * the standalone demo.
// The button opens the contribute flow with the sector (and the field) filled in and the page to come back to.
import { esc } from "./utils.js";
import { start as startFields, contentRoot, sectionName } from "./fields.js";

export const HEADER_LABEL = "Contribute to this sector";
export const PLUS = '<svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.5" stroke-linecap="round" aria-hidden="true" focusable="false"><path d="M12 5v14M5 12h14"></path></svg>';
const HEADROW = "data-rv-headrow";

/** The contribute flow's address with the sector (and field) filled in and the page to come back to (return_to); kind ("Suggestion")
 *  and source ("directory": a RoboValley Directory page) when given. On the website `form` is the app's /contribute address, which
 *  routes by role (administrators and moderators to Moderation, members to the form, visitors to sign in first). */
export function contributeHref(form, { sector = "", field = "", kind = "", source = "", resourcePath = "", resourceUrl = "", returnTo = "" } = {}) {
  const base = form || "/contribute-now/";
  const u = new URL(base, "https://rv.invalid/");
  if (sector) u.searchParams.set("sector", sector);
  if (field) u.searchParams.set("field", field);
  if (kind) u.searchParams.set("kind", kind);
  if (source === "directory") u.searchParams.set("source", "directory");
  if (resourcePath) u.searchParams.set("resource_path", resourcePath);
  if (resourceUrl) u.searchParams.set("resource_url", resourceUrl);
  if (returnTo) u.searchParams.set("return_to", returnTo);
  return /^https?:|^\/\//i.test(base) ? u.toString() : u.toString().replace("https://rv.invalid", "");
}

/** The header button. */
export const headerButtonHtml = (href, label = HEADER_LABEL) =>
  `<a class="rv-contribute-btn rv-contribute-btn--header" href="${esc(href)}">${PLUS}<span>${esc(label)}</span></a>`;

/** A header row for a page that has no sector-page layout of its own (the app's reviewer screens): the bar sticks to the top. */
export const sectorHeaderHtml = ({ title, href, sub = "" }) => `<div class="rv-sector-headbar" data-rv-sector-header>
  <div class="rv-sector-headbar__text"><h1 class="rv-sector-title">${esc(title)}</h1>${sub ? `<p class="rv-sector-sub">${esc(sub)}</p>` : ""}</div>
  <div class="rv-sector-cta">${headerButtonHtml(href)}</div></div>`;

/**
 * A whole sector page: the title, the cards (fields) in the left column, the sticky button on the right. `fields`:
 * [{ id, title, html, source? }] (html is trusted markup made by the caller; source "suggested" or "plugin" only labels the demo).
 */
export function sectorPageHtml({ sector, fields = [], href, suggestHref = "", intro = "" }) {
  const cards = fields.map((f) => `<section class="rv-sector-card" data-rv-field="${esc(f.id)}" data-rv-field-label="${esc(f.title)}"${f.source ? ` data-rv-field-source="${esc(f.source)}"` : ""}>
      <h2>${esc(f.title)}</h2>${f.html || ""}</section>`).join("");
  return `<div class="rv-sector-page" data-rv-sector="${esc(sector.slug)}">
  <div class="rv-sector-grid">
    <div class="rv-sector-main">
      <div class="rv-sector-head"><h1 class="rv-sector-title">${esc(sector.name)}</h1>${intro ? `<p class="rv-sector-sub">${esc(intro)}</p>` : ""}</div>
      <div class="rv-fields-root" data-rv-sector="${esc(sector.slug)}">${cards}</div>
      ${suggestHref ? `<p class="rv-sector-suggest"><a class="rv-sector-suggest__link" href="${esc(suggestHref)}">+ Suggest a field</a> <span>Missing something? Suggest a new field for this sector; it appears here once it is approved.</span></p>` : ""}
    </div>
    <aside class="rv-sector-aside" aria-label="Contribute"><div class="rv-sector-cta">${headerButtonHtml(href)}</div></aside>
  </div>
</div>`;
}

/** Wide tables scroll sideways inside their card instead of stretching the page. */
export function wrapTables(root) {
  for (const t of root.querySelectorAll("table")) {
    if (t.parentElement && t.parentElement.classList.contains("rv-table-scroll")) continue;
    const w = root.ownerDocument.createElement("div");
    w.className = "rv-table-scroll";
    t.parentNode.insertBefore(w, t);
    w.appendChild(t);
  }
}

/** A heading's grey description: the paragraph right after it in the same block (short, text only), or null. */
export function descriptionOf(heading) {
  const n = heading.nextElementSibling;
  return n && n.tagName === "P" && !n.querySelector("h1, h2, h3, h4, h5, h6, section, div, table, img") && n.textContent.trim() && n.textContent.length <= 600 ? n : null;
}

/**
 * THE heading row: the heading and its grey description on the left, "+ Contribute to this sector" on the right, vertically centred;
 * on phones the button goes below the description at full width (sector.css). One component for every sector heading: a sector
 * page's title and each sector's heading on a page that lists sectors. The heading itself is moved into the row (inside the same
 * block, so the theme's and the builder's own heading styles still apply). Safe to run again after any change: an existing row only
 * gets its address updated, and a row or button something removed or hid comes back. Returns the row.
 */
export function attachHeading(doc, heading, href, label = HEADER_LABEL) {
  if (!heading || !heading.parentNode) return null;
  let row = heading.parentElement && heading.parentElement.closest(`[${HEADROW}]`);
  if (!row) {
    row = newRow(doc);
    const desc = descriptionOf(heading);
    heading.parentNode.insertBefore(row, heading);
    row.firstElementChild.appendChild(heading);
    if (desc) row.firstElementChild.appendChild(desc);
  }
  return withButton(doc, row, href, label);
}
function newRow(doc) {
  const row = doc.createElement("div");
  row.className = "rv-sector-headrow";
  row.setAttribute(HEADROW, "");
  row.innerHTML = '<div class="rv-sector-headrow__text"></div>';
  return row;
}
/** The row's button (the last child), put back if it was removed, unhidden, with this address. */
function withButton(doc, row, href, label = HEADER_LABEL) {
  let cta = Array.from(row.children).find((c) => c.classList.contains("rv-sector-headrow__cta"));
  if (!cta) {
    cta = doc.createElement("div");
    cta.className = "rv-sector-cta rv-sector-headrow__cta";
    cta.innerHTML = headerButtonHtml(href, label);
    row.appendChild(cta);
  }
  let a = cta.querySelector(".rv-contribute-btn--header");
  if (!a) { cta.innerHTML = headerButtonHtml(href, label); a = cta.querySelector(".rv-contribute-btn--header"); }
  if (a.getAttribute("href") !== href) a.setAttribute("href", href);
  if (row.lastElementChild !== cta) row.appendChild(cta);
  for (const n of [row, cta, a]) { if (n.hasAttribute("hidden")) n.removeAttribute("hidden"); if (n.hasAttribute("style")) n.removeAttribute("style"); }
  return row;
}

const TITLE = ".entry-header .entry-title, h1.entry-title, .elementor-widget-theme-post-title .elementor-heading-title, main h1:not(.rv-sector-title)";
const backTo = (doc, opts) => opts.returnTo || (doc.defaultView && /^https?:/.test(doc.defaultView.location.href) ? doc.defaultView.location.href : "");

/** A sector page laid out by the theme (the website): the heading row on the page title; on a page with its title switched off, a
 *  row with the button alone above the content. Returns the row. */
export function attachHeader(doc, opts) {
  const href = contributeHref(opts.form, { sector: opts.sector, source: opts.source, returnTo: backTo(doc, opts) });
  const title = doc.querySelector(TITLE);
  let row = null;
  if (title) row = attachHeading(doc, title, href);
  else {
    const content = doc.querySelector(".rv-fields-root") || doc.querySelector("main");
    if (!content || !content.parentNode) return null;
    row = Array.from(content.parentNode.children).find((c) => c.hasAttribute(HEADROW)) || null;
    if (!row) { row = newRow(doc); content.parentNode.insertBefore(row, content); }
    row = withButton(doc, row, href);
  }
  if (row && doc.body && !doc.body.classList.contains("rv-has-sector-heading")) doc.body.classList.add("rv-has-sector-heading");
  return row;
}

const norm = (s) => String(s ?? "").toLowerCase().replace(/&/g, " and ").replace(/[^a-z0-9]+/g, " ").trim();
const pathOf = (u, doc) => { try { return new URL(u, doc.baseURI).pathname.replace(/\/+$/, "") || "/"; } catch { return ""; } };
const CHROME = "header:not(.entry-header), footer, nav, .site-header, .site-footer, #masthead, #colophon, [role=banner], [role=contentinfo], [role=navigation], .rv-sector-bar";
const LIST_HEADINGS = "h1, h2, h3, h4, [data-rv-sector-heading], .rv-sector-heading";
const listRoot = (doc, opts) => { const scope = opts.root || doc; return scope.querySelector(".rv-sector-list-root") || contentRoot(scope); };

/** The sector a heading on a list page stands for: marked (data-rv-sector-heading="<slug>"), linking to the sector's page, or reading
 *  exactly one of the sector's names (its page title or its label in the sector bar; "Agriculture & Dairy" = "agriculture and dairy").
 *  Never a slug made up from the text. */
export function sectorOfHeading(h, sectors, doc = h.ownerDocument) {
  const marked = (h.getAttribute("data-rv-sector-heading") || "").trim();
  if (marked) return sectors.find((x) => x.slug === marked) || { slug: marked, name: h.textContent.replace(/\s+/g, " ").trim() };
  const links = Array.from(h.querySelectorAll("a[href]")).map((a) => pathOf(a.getAttribute("href"), doc));
  const text = norm(h.textContent);
  return sectors.find((x) => x.url && links.includes(pathOf(x.url, doc)))
    || sectors.find((x) => text && [x.name, ...(Array.isArray(x.names) ? x.names : [])].some((n) => norm(n) === text)) || null;
}

/** A list page's sector headings, each with its sector, in page order. */
function listHeadings(doc, opts) {
  const sectors = Array.isArray(opts.sectors) ? opts.sectors.filter((x) => x && x.slug) : [];
  const root = listRoot(doc, opts);
  const extra = (Array.isArray(opts.headingSelectors) ? opts.headingSelectors : []).filter((x) => typeof x === "string" && x.trim());
  let found = [];
  for (const sel of [LIST_HEADINGS, ...extra]) {
    try { found.push(...root.querySelectorAll(sel)); } catch { /* a selector a plugin got wrong is skipped */ }
  }
  found = Array.from(new Set(found)).filter((h) => !h.closest(".rv-sector-headrow__cta") && !h.closest(CHROME));
  return found.map((h) => [h, sectorOfHeading(h, sectors, doc)]).filter(([, s]) => s);
}

/**
 * A page that lists sectors (the Robots by Sector page itself, the RoboValley Directory): the heading row on every sector's heading,
 * each with its own sector. `opts.sectors`: [{ slug, name, url }] from the server (every current sector; a new one is in the list as
 * soon as its page is published). Headings that are not a sector's are left alone. Returns the rows.
 */
export function attachListHeadings(doc, opts) {
  return listHeadings(doc, opts).map(([h, s]) => attachHeading(doc, h, contributeHref(opts.form,
    { sector: s.slug, source: opts.source, resourcePath: `${sectionName(opts.group)} › ${s.name}`, returnTo: backTo(doc, opts) }))).filter(Boolean);
}

/** For tests and checks: the sector headings of a list page that have no working button in their row. */
export function missingHeadingButtons(doc, opts) {
  return listHeadings(doc, opts).map(([h]) => h)
    .filter((h) => { const row = h.closest(`[${HEADROW}]`); return !row || !row.querySelector(".rv-sector-headrow__cta .rv-contribute-btn--header[href]"); });
}

/** Runs `pass` (it returns the heading rows) now and again, debounced, after any change to the page, and whenever one of our rows or
 *  buttons gets a style, hidden or class change; our own changes settle after one more pass (a pass changes nothing that is right). */
function keepApplied(doc, opts, pass) {
  const view = doc.defaultView || globalThis;
  let queued = false;
  const watched = new WeakSet();
  const Obs = view.MutationObserver;
  const queue = () => { if (!queued) { queued = true; view.setTimeout(run, 30); } };
  const mine = Obs ? new Obs(queue) : null;
  const page = Obs ? new Obs(queue) : null;
  function run() {
    queued = false;
    for (const row of pass() || []) {
      for (const n of [row, ...row.querySelectorAll(".rv-sector-headrow__cta, .rv-contribute-btn--header")]) {
        if (mine && !watched.has(n)) { watched.add(n); mine.observe(n, { attributes: true, attributeFilter: ["style", "hidden", "class"] }); }
      }
    }
  }
  run();
  if (page) page.observe(opts.root || doc.body, { childList: true, subtree: true });
  doc.addEventListener("rv:fields-changed", queue);
  return { refresh: run, stop: () => { if (page) page.disconnect(); if (mine) mine.disconnect(); doc.removeEventListener("rv:fields-changed", queue); } };
}

/**
 * Starts everything on a sector page: the heading row on the title (unless the page already has its own header), wide tables, and the
 * button on every field; all of it is put back after any change to the page. On a page that lists sectors (opts.kind "list"): the
 * heading row on every sector's heading, no field buttons (its sections are not one sector's fields). With opts.fieldButtons === false
 * (the website's sector pages, plugin 1.9.1): the heading row only, kept there the same way, and no field gets a button (the one
 * "Contribute to this sector" of a sector page is the one next to its heading). Returns { refresh, stop }.
 */
export function startSectorPage(opts = {}, doc = document) {
  if (opts.kind === "list") return keepApplied(doc, opts, () => attachListHeadings(doc, opts));
  const extra = () => {
    const row = opts.header !== false ? attachHeader(doc, opts) : null;
    for (const r of (opts.root || doc).querySelectorAll(".rv-fields-root")) wrapTables(r);
    return row ? [row] : [];
  };
  if (opts.fieldButtons === false) return keepApplied(doc, opts, extra);
  extra();
  const fields = startFields({ ...opts, onPass: extra }, doc);
  return fields;
}
