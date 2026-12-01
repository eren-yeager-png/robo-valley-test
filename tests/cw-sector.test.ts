// @vitest-environment jsdom
// The shared sector page (public/cw/js/sector.js): "+ Contribute to this sector" on EVERY sector heading (the heading row: heading and
// grey description on the left, the button on the right), the same component on the website (a theme's page: title + content; a page
// that lists sectors: one row per sector heading; Robots by Sector and RoboValley Directory) and in the app (a page it renders itself).
// The website's sector pages (plugin 1.9.1: fieldButtons false) have exactly ONE "Contribute to this sector", next to the heading, and
// no field button ever (not after a re-render either); the app's pages keep a button on every field. The GUARDS: a sector page without
// its header button or with a second "Contribute to this sector", a sector heading on a list page without its button, or an app field
// without its button, fails here.
import { readFileSync } from "node:fs";
import { afterEach, beforeEach, describe, expect, it } from "vitest";
import * as S from "../public/cw/js/sector.js";
import * as F from "../public/cw/js/fields.js";

const settle = async () => { for (let i = 0; i < 6; i++) await new Promise((r) => setTimeout(r, 40)); };
const OPTS = { sector: "agriculture-dairy", sectorName: "Agriculture and Dairy", form: "https://site.example/contribute-now/", off: [] as string[] };
let handle: { stop: () => void } | null = null;
const headerButtons = () => document.querySelectorAll(".rv-contribute-btn--header");
/** THE GUARD for a whole sector page: exactly one header button, and no rendered field without its own button. */
function assertSectorPage(opts = OPTS) {
  expect(headerButtons(), "the header button").toHaveLength(1);
  const h = new URL((headerButtons()[0] as HTMLAnchorElement).href);
  expect(h.searchParams.get("sector")).toBe(opts.sector);
  expect(F.missingButtons(document, opts), "fields without their button").toEqual([]);
}
/** The website's sector pages start the way the plugin's script starts them (1.9.1): the heading's button only. */
const WEBSITE = { ...OPTS, fieldButtons: false };
const contributeLinks = () => Array.from(document.querySelectorAll("a")).filter((a) => a.textContent!.includes("Contribute to this sector"));
/** THE GUARD for a website sector page: exactly one "Contribute to this sector" (the heading's), and no field button at all. */
function assertWebsitePage(opts: { sector: string } = WEBSITE) {
  expect(headerButtons(), "the header button").toHaveLength(1);
  expect(new URL((headerButtons()[0] as HTMLAnchorElement).href).searchParams.get("sector")).toBe(opts.sector);
  expect(contributeLinks(), "every \"Contribute to this sector\" on the page").toHaveLength(1);
  expect(document.querySelectorAll(".rv-contribute-btn--field, .rv-contribute-field"), "field buttons").toHaveLength(0);
}
const WP_PAGE = `<header class="site-header"><nav class="rv-sector-bar"><a class="rv-pill">Agriculture &amp; Dairy</a><a class="rv-pill rv-suggest">+ Suggest a field</a></nav></header>
<main id="primary" class="site-main"><article class="page type-page">
  <header class="entry-header"><h1 class="entry-title">Agriculture and Dairy</h1></header>
  <div class="entry-content"><div class="rv-fields-root" data-rv-sector="agriculture-dairy">
    <div class="rv-rt"><h3>About this sector</h3><p>A rich-text block.</p><p>https://example.com/averyveryveryveryveryveryveryveryveryveryverylongaddresswithoutanyspaceatallinit/more/more/more</p>
      <table><tr><td>one very long cell without wrapping</td><td>two</td><td>three</td><td>four</td><td>five</td><td>six</td></tr></table></div>
    <section><h2>Drone sprayers</h2><p>x</p></section>
  </div></div></article></main><footer class="site-footer"></footer>`;

beforeEach(() => { document.body.innerHTML = ""; });
afterEach(() => { handle?.stop(); handle = null; });

describe("on the website (a theme's page: its own title and content)", () => {
  it("puts ONE header button in a row with the title (title left, button right), and no button on the fields; tables scroll inside their card", async () => {
    document.body.innerHTML = WP_PAGE;
    handle = S.startSectorPage(WEBSITE, document);
    await settle();
    assertWebsitePage();
    const row = document.querySelector(".entry-header > .rv-sector-headrow")!; // inside the theme's own header block
    expect(row.firstElementChild!.className).toBe("rv-sector-headrow__text");
    expect(row.firstElementChild!.firstElementChild!.matches("h1.entry-title")).toBe(true); // the title on the left, the theme's styles still apply
    expect(row.lastElementChild!.matches(".rv-sector-headrow__cta")).toBe(true); // the button on the right
    expect(row.lastElementChild!.querySelector(".rv-contribute-btn.rv-contribute-btn--header svg")).not.toBeNull(); // with its "+" icon
    expect(document.body.classList.contains("rv-has-sector-heading")).toBe(true); // the current form's own button gives way
    expect(document.querySelector("table")!.parentElement!.classList.contains("rv-table-scroll")).toBe(true);
    const back = new URL((headerButtons()[0] as HTMLAnchorElement).href).searchParams.get("return_to");
    expect(back).toBe(location.href); // the flow can bring the visitor back here
  });
  it("is persistent: a removed header button or row comes back; a re-rendered page gets its ONE button again, and no field button comes back", async () => {
    document.body.innerHTML = WP_PAGE;
    handle = S.startSectorPage(WEBSITE, document);
    document.querySelector(".rv-sector-headrow__cta")!.remove();
    await settle();
    assertWebsitePage();
    document.querySelector(".entry-header")!.innerHTML = `<h1 class="entry-title">Agriculture and Dairy</h1>`; // the theme re-renders its header
    await settle();
    assertWebsitePage();
    document.querySelector(".rv-fields-root")!.innerHTML = `<section><h2>Re-rendered field</h2><div class="rv-rt-callout"><strong>If you work in this field</strong></div></section>`;
    await settle();
    assertWebsitePage();
  });
  it("a field added later (an approved \"Suggest a field\", a plugin's section) gets no button: the page keeps its one", async () => {
    document.body.innerHTML = WP_PAGE;
    handle = S.startSectorPage(WEBSITE, document);
    const root = document.querySelector(".rv-fields-root")!;
    root.insertAdjacentHTML("beforeend", `<section data-rv-field="greenhouse-robots"><h2>Greenhouse robots</h2><p>Approved.</p></section>`);
    root.insertAdjacentHTML("beforeend", `<div class="e-con e-parent acme-dealers"><h2>Local dealers</h2></div>`);
    await settle();
    assertWebsitePage();
  });
  it("without a theme title (a page with its title switched off) the button still goes in a row above the content", async () => {
    document.body.innerHTML = `<main><article><div class="entry-content"><div class="rv-fields-root"><section><h2>Only field</h2></section></div></div></article></main>`;
    handle = S.startSectorPage(WEBSITE, document);
    await settle();
    assertWebsitePage();
  });
});

describe("on a RoboValley Directory sector page", () => {
  it("the same heading row, its one button carrying source=directory; no field button", async () => {
    document.body.innerHTML = WP_PAGE;
    const opts = { ...WEBSITE, group: "directory", source: "directory" };
    handle = S.startSectorPage(opts, document);
    await settle();
    assertWebsitePage(opts);
    expect(new URL((headerButtons()[0] as HTMLAnchorElement).href).searchParams.get("source")).toBe("directory");
  });
  it("with field buttons on (the app's pages), a field button keeps carrying source=directory and the Directory as the place on the site", async () => {
    document.body.innerHTML = WP_PAGE;
    const opts = { ...OPTS, group: "directory", source: "directory" };
    handle = S.startSectorPage(opts, document);
    await settle();
    assertSectorPage(opts);
    const field = new URL((document.querySelector(".rv-contribute-btn--field") as HTMLAnchorElement).href);
    expect(field.searchParams.get("source")).toBe("directory");
    expect(field.searchParams.get("resource_path")).toMatch(/^RoboValley Directory › Agriculture and Dairy › /);
  });
});

// A page that lists sectors: the Robots by Sector page itself, the RoboValley Directory. The server sends every current sector.
const SECTORS = [
  { slug: "agriculture-dairy", name: "Agriculture & Dairy", url: "https://site.example/robots-by-sector/agriculture-dairy/" },
  { slug: "healthcare", name: "Healthcare", url: "https://site.example/robots-by-sector/healthcare/" },
  { slug: "education", name: "Education", url: "https://site.example/robots-by-sector/education/" },
  { slug: "construction-and-infrastructure", name: "Construction and Infrastructure: A Very Long Sector Name That Has To Wrap On Small Screens", url: "https://site.example/robots-by-sector/construction-and-infrastructure/" },
];
const LIST_OPTS = { kind: "list", group: "robots", source: "", sectors: SECTORS, form: "https://app.example/contribute?form=https%3A%2F%2Fsite.example%2Fcontribute-now%2F", off: [] as string[] };
const LIST_PAGE = `<header class="site-header"><nav class="rv-sector-bar"><a class="rv-pill">Agriculture &amp; Dairy</a></nav><h2>Menu</h2></header>
<main><article><header class="entry-header"><h1 class="entry-title">Robots by Sector</h1></header>
  <div class="entry-content"><div class="rv-sector-list-root" data-rv-sector-group="robots">
    <h2>Agriculture &amp; Dairy</h2><p>Farm and dairy robots: milking, spraying, weeding.</p><p>More text that is not the description.</p>
    <div class="wp-block-group"><h3><a href="/robots-by-sector/healthcare/">Our health robots</a></h3><p>Pharmacy, delivery, rehabilitation.</p></div>
    <div class="elementor-widget-heading"><div class="elementor-widget-container"><h2 class="elementor-heading-title" data-rv-sector-heading="education">Learning &amp; schools</h2></div></div>
    <h2>Construction and Infrastructure: A Very Long Sector Name That Has To Wrap On Small Screens</h2>
    <h2>Why robots?</h2><p>Not a sector.</p>
  </div></div></article></main><footer class="site-footer"><h2>Footer</h2></footer>`;
const rowOf = (text: string) => Array.from(document.querySelectorAll(".rv-sector-headrow")).find((r) => r.querySelector(".rv-sector-headrow__text")!.textContent!.includes(text))!;
const hrefOf = (text: string) => new URL((rowOf(text).querySelector(".rv-contribute-btn--header") as HTMLAnchorElement).href);

describe("on a page that lists sectors (sector lists)", () => {
  it("EVERY sector heading gets the heading row with its own sector: by its name, by its link, or marked; nothing else does", async () => {
    document.body.innerHTML = LIST_PAGE;
    handle = S.startSectorPage(LIST_OPTS, document);
    await settle();
    expect(S.missingHeadingButtons(document, LIST_OPTS), "sector headings without their button").toEqual([]);
    expect(headerButtons()).toHaveLength(4); // the four sectors; not the page title, "Why robots?", the menu or the footer
    expect(hrefOf("Agriculture").searchParams.get("sector")).toBe("agriculture-dairy"); // by its name ("&" = "and"), never a slug made from the text
    expect(hrefOf("Our health robots").searchParams.get("sector")).toBe("healthcare"); // by its link
    expect(hrefOf("Learning").searchParams.get("sector")).toBe("education"); // marked data-rv-sector-heading
    expect(hrefOf("Agriculture").searchParams.get("resource_path")).toBe("Robots by Sector › Agriculture & Dairy");
    expect(hrefOf("Agriculture").searchParams.get("form")).toBe("https://site.example/contribute-now/"); // through the app's /contribute
    expect(document.querySelectorAll(".rv-contribute-btn--field")).toHaveLength(0); // a list page's sections are not fields
    // the grey description (the paragraph right after the heading) sits under the heading, on the left
    expect(rowOf("Agriculture").querySelector(".rv-sector-headrow__text")!.children).toHaveLength(2);
    expect(rowOf("Agriculture").querySelector(".rv-sector-headrow__text > p")!.textContent).toBe("Farm and dairy robots: milking, spraying, weeding.");
    expect(document.querySelector(".entry-title")!.closest(".rv-sector-headrow")).toBeNull();
  });
  it("a new sector added to the page later gets its button by itself (MutationObserver), and a removed button comes back", async () => {
    document.body.innerHTML = LIST_PAGE;
    const opts = { ...LIST_OPTS, sectors: [...SECTORS, { slug: "space", name: "Space", url: "https://site.example/robots-by-sector/space/" }] };
    handle = S.startSectorPage(opts, document);
    await settle();
    document.querySelector(".rv-sector-list-root")!.insertAdjacentHTML("beforeend", "<h2>Space</h2><p>Robots in orbit.</p>");
    rowOf("Our health robots").querySelector(".rv-sector-headrow__cta")!.remove();
    await settle();
    expect(S.missingHeadingButtons(document, opts)).toEqual([]);
    expect(hrefOf("Space").searchParams.get("sector")).toBe("space");
    expect(headerButtons()).toHaveLength(5);
  });
  it("a sector goes by every name the server knows (its page title and its label in the sector bar): a heading may use either", async () => {
    document.body.innerHTML = `<main><div class="rv-sector-list-root"><h2>Agriculture and Dairy</h2><p>x</p><h2>Health directory</h2><p>y</p></div></main>`;
    const opts = { ...LIST_OPTS, group: "directory", source: "directory", sectors: [
      { slug: "agriculture-dairy", name: "Agriculture and Dairy", names: ["Agriculture and Dairy", "Dairy directory"], url: "https://site.example/robovalley-directory/agri-dairy/" },
      { slug: "healthcare", name: "Healthcare", names: ["Healthcare", "Health directory"], url: "https://site.example/robovalley-directory/healthcare/" }] };
    handle = S.startSectorPage(opts, document);
    await settle();
    expect(S.missingHeadingButtons(document, opts)).toEqual([]);
    expect(hrefOf("Agriculture").searchParams.get("sector")).toBe("agriculture-dairy");
    expect(hrefOf("Health directory").searchParams.get("sector")).toBe("healthcare");
  });
  it("in the RoboValley Directory: source=directory and the Directory as the place on the site", async () => {
    document.body.innerHTML = LIST_PAGE;
    const opts = { ...LIST_OPTS, group: "directory", source: "directory" };
    handle = S.startSectorPage(opts, document);
    await settle();
    expect(hrefOf("Agriculture").searchParams.get("source")).toBe("directory");
    expect(hrefOf("Agriculture").searchParams.get("resource_path")).toBe("RoboValley Directory › Agriculture & Dairy");
  });
});

describe("in the app (a page rendered with the same component)", () => {
  const FIELDS = [
    { id: "about", title: "About this sector", html: "<p>Farms and dairies.</p>" },
    { id: "milking-robots", title: "Milking robots", html: "<p>Robots that milk cows.</p>" },
    { id: "greenhouse-robots", title: "Greenhouse robots", html: "<p>Suggested by a member, approved.</p>", source: "suggested" },
  ];
  it("renders the title, the header button (sticky aside) and the cards; every card gets its field button", async () => {
    document.body.innerHTML = `<main>${S.sectorPageHtml({ sector: { slug: "agriculture-dairy", name: "Agriculture and Dairy" }, fields: FIELDS, href: S.contributeHref(OPTS.form, { sector: "agriculture-dairy", returnTo: "/dashboard/sectors/agriculture-dairy" }), suggestHref: "/x" })}</main>`;
    handle = S.startSectorPage({ ...OPTS, header: false }, document);
    await settle();
    assertSectorPage();
    expect(document.querySelector(".rv-sector-title")!.textContent).toBe("Agriculture and Dairy");
    expect(document.querySelector(".rv-sector-aside .rv-contribute-btn--header")).not.toBeNull();
    expect(Array.from(document.querySelectorAll("[data-rv-field-id]")).map((f) => f.getAttribute("data-rv-field-id"))).toEqual(["about", "milking-robots", "greenhouse-robots"]);
    expect(document.querySelector(".rv-sector-suggest a")!.textContent).toBe("+ Suggest a field");
  });
  it("the reviewer screens' header bar: title on the left, the button on the right", () => {
    document.body.innerHTML = S.sectorHeaderHtml({ title: "Agriculture and Dairy", href: "/contribute-now/?sector=agriculture-dairy" });
    expect(document.querySelector(".rv-sector-headbar .rv-sector-title")!.textContent).toBe("Agriculture and Dairy");
    expect(headerButtons()).toHaveLength(1);
    expect(headerButtons()[0].textContent).toBe(S.HEADER_LABEL);
  });
  it("contributeHref keeps the sector, the field, the resource and the way back; a relative form stays relative", () => {
    expect(S.contributeHref("/contribute-now/", { sector: "agriculture-dairy", field: "milking-robots", returnTo: "/dashboard/sectors/agriculture-dairy" }))
      .toBe("/contribute-now/?sector=agriculture-dairy&field=milking-robots&return_to=%2Fdashboard%2Fsectors%2Fagriculture-dairy");
    expect(S.contributeHref("https://site.example/share-your-idea/", { sector: "x" })).toBe("https://site.example/share-your-idea/?sector=x");
  });
});

describe("the shared stylesheet (public/cw/sector.css)", () => {
  const css = readFileSync("public/cw/sector.css", "utf8").replace(/\/\*[\s\S]*?\*\//g, "");
  const rule = (sel: string) => (css.match(new RegExp(sel.replace(/[.*+?^${}()|[\]\\]/g, "\\$&") + "\\s*\\{([^}]*)\\}")) || [])[1] || "";
  it("the header button matches the reference: white, green border, green bold text, 8px corners, light green on hover", () => {
    const b = rule(".rv-contribute-field .rv-contribute-btn.rv-contribute-btn--field");
    for (const d of ["background: #FFFFFF !important", "border: 1.5px solid #237A33 !important", "color: #237A33 !important", "font-weight: 700 !important", "border-radius: 8px !important"]) expect(b).toContain(d);
    expect(rule(".rv-contribute-field .rv-contribute-btn.rv-contribute-btn--field:hover")).toContain("background: #F1F8F2 !important");
  });
  it("the heading row: heading and grey description on the left, the button on the right, vertically centred; long names wrap", () => {
    expect(rule(".rv-sector-headrow")).toMatch(/display: flex !important;[\s\S]*align-items: center !important;[\s\S]*justify-content: space-between !important/);
    expect(rule(".rv-sector-headrow__text")).toMatch(/min-width: 0;[\s\S]*overflow-wrap: anywhere/);
    expect(rule(".rv-sector-headrow__text > :not(:first-child)")).toContain("color: var(--muted, #6B7280)");
    expect(rule(".rv-sector-headrow__cta")).toContain("flex: 0 0 auto");
  });
  it("sticky: the app's aside sticks to the top, each field's button to the bottom of its field; never position: fixed", () => {
    expect(rule(".rv-sector-aside")).toMatch(/position: sticky/);
    expect(rule(".rv-contribute-field")).toMatch(/position: sticky !important;[\s\S]*bottom: 12px !important/);
    expect(css).not.toMatch(/position:\s*fixed/);
    expect(css).not.toContain("rv-sector-rail"); // the old zero-size rail is gone: one heading row for every heading
  });
  it("phones and tablets: the header button below the title at full width; long words wrap; wide tables scroll in their card", () => {
    expect(css).toMatch(/@media \(max-width: 921px\)\s*\{[\s\S]*\.rv-sector-aside \.rv-contribute-btn\.rv-contribute-btn--header[\s\S]*width: 100% !important/);
    expect(css).toMatch(/@media \(max-width: 921px\)\s*\{[\s\S]*\.rv-sector-headrow \{ flex-direction: column !important; align-items: stretch !important; \}/); // full width below the description
    expect(rule(".rv-fields-root, .rv-sector-card")).toContain("overflow-wrap: anywhere");
    expect(rule(".rv-table-scroll")).toContain("overflow-x: auto");
  });
  it("follows the page's light or dark theme: the cards, the page text, the intro and \"Suggest a field\" use the page's colour tokens (white cards as the fallback)", () => {
    expect(rule(".rv-sector-card")).toMatch(/background: var\(--surface, #FFFFFF\);[\s\S]*border: 1px solid var\(--line, #E1E4EA\);[\s\S]*color: var\(--fg, #1B1F3B\)/);
    expect(rule(".rv-sector-page")).toContain("color: var(--fg, #1F2937)");
    expect(rule(".rv-sector-sub")).toContain("color: var(--muted, #4B5563)");
    expect(rule(".rv-sector-suggest")).toContain("color: var(--muted, #4B5563)");
    expect(rule(".rv-sector-suggest__link")).toContain("color: var(--navy, #237A33)"); // on the page background, not a card
  });
  it("every selector is namespaced (it cannot restyle the theme)", () => {
    const selectors = (css.match(/(^|[};])\s*([^{}@;]+)\{/g) || []).map((m) => m.replace(/^[};]?\s*/, "").replace(/\{$/, "").trim()).filter(Boolean);
    for (const sel of selectors) for (const one of sel.split(",")) expect(one.trim(), one).toMatch(/^\.(rv-contribute-|rv-sector-|rv-has-|rv-cf-|rv-fields-root|rv-table-scroll)/);
  });
});

describe("the portal screens' stylesheet (public/cw/portal.css)", () => {
  const css = readFileSync("public/cw/portal.css", "utf8").replace(/\/\*[\s\S]*?\*\//g, "");
  const rule = (sel: string) => (css.match(new RegExp(sel.replace(/[.*+?^${}()|[\]\\]/g, "\\$&") + "\\s*\\{([^}]*)\\}")) || [])[1] || "";
  it("follows the page's light or dark theme (its tokens, with the demo's light colours as fallbacks), so no text is dark on dark or light on white", () => {
    expect(rule(".rv-sector-tile")).toMatch(/border: 1px solid var\(--line, #E1E4EA\);[\s\S]*background: var\(--surface, #FFFFFF\);[\s\S]*color: var\(--fg, inherit\)/);
    expect(rule(".rv-mine-note")).toContain("color: var(--muted, #475569)");
    expect(rule(".rv-mine-detail td")).toContain("background: var(--bg, #F8FAFC)");
    expect(rule(".rv-sector-tile__link")).toContain("color: var(--teal, #237A33)"); // on the tile (a card)
    expect(rule(".rv-mine-clear")).toContain("color: var(--navy, #237A33)"); // on the page background
  });
  it("table cells wrap a long address without squeezing a column until ordinary words break in the middle", () => {
    expect(rule(".rv-mine-table th, .rv-mine-table td")).toContain("overflow-wrap: break-word");
    expect(rule(".rv-mine-table th, .rv-mine-table td")).not.toContain("anywhere");
  });
});
