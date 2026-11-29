// Contribution workflow: the public Community Ideas page (WordPress page, shortcode [rv_community_ideas]; and the demo). Reads the
// public API every time it is shown (never a cached copy) and draws each idea with the SAME card the Publish Preview showed.
// Grouped by sector in Sector Forms' order, only sectors that have ideas; "Not sure" is listed last as "Other ideas".
// Above them, the portal's sector grid (sector-grid.js, plugin 1.6.0): "All sectors" and one card per sector with ideas; a card shows
// that sector's ideas only. Published ideas only, as always.
import { $, esc } from "./utils.js";
import { MESSAGES, NOT_SURE, OTHER_IDEAS } from "./lists.js";
import { renderListedCard } from "./card.js";
import { RestAdapter } from "./api.js";
import { bindSectorGrid, plural, sectorGridHtml } from "./sector-grid.js";

export async function mount(el, opts = {}) {
  const adapter = opts.adapter || new RestAdapter(el.getAttribute("data-api-base") || "");
  el.classList.add("rv-app");
  el.innerHTML = `<section aria-labelledby="rv-site-h"><div class="rv-site-head"><h2 id="rv-site-h">RoboValley – Community Ideas</h2><p>Public website. Only contributions an Admin has published appear here.</p></div><div class="rv-site-body" aria-live="polite"><p class="rv-empty">Loading…</p></div></section>`;
  const body = $(el, ".rv-site-body");
  let items, sectors;
  try {
    [{ items }, { sectors }] = await Promise.all([adapter.publicList(), adapter.formConfig().catch(() => ({ sectors: [] }))]);
  } catch (e) {
    body.innerHTML = `<div class="rv-notice rv-n-err" role="alert">${esc(e && e.status === 503 ? "Community Ideas is not available right now. Please try again later." : MESSAGES.failed)}</div>`;
    return;
  }
  if (!items.length) { body.innerHTML = `<p class="rv-empty">${esc(MESSAGES.publicEmpty)}</p>`; return; }
  const order = (sectors || []).map((s) => s.slug);
  const groups = new Map();
  for (const r of items) { const k = r.sector || NOT_SURE; if (!groups.has(k)) groups.set(k, { name: k === NOT_SURE ? OTHER_IDEAS : r.sectorName, items: [] }); groups.get(k).items.push(r); }
  const rank = (k) => (k === NOT_SURE ? 1e6 : order.indexOf(k) === -1 ? 1e5 : order.indexOf(k));
  const sorted = Array.from(groups.entries()).sort((a, b) => rank(a[0]) - rank(b[0]) || a[1].name.localeCompare(b[1].name));
  let picked = "";
  const draw = () => {
    const cards = sorted.map(([k, g]) => ({ slug: k, name: g.name, meta: plural(g.items.length, "idea") }));
    body.innerHTML = `${sorted.length > 1 ? sectorGridHtml({ sectors: cards, selected: picked, label: "Sectors", compact: true, all: { name: "All sectors", meta: plural(items.length, "idea") } }) : ""}
      <div class="rv-site-groups">${sorted.filter(([k]) => !picked || k === picked).map(([k, g]) =>
        `<section class="rv-sector" aria-labelledby="rv-sec-${esc(k)}"><h3 id="rv-sec-${esc(k)}">${esc(g.name)}</h3>${g.items.map(renderListedCard).join("")}</section>`).join("")}</div>`;
    bindSectorGrid(body, (slug) => { picked = slug === picked ? "" : slug; draw(); const c = body.querySelector(`.rv-sg [data-sector="${slug}"]`); if (c) c.focus(); });
  };
  draw();
}
