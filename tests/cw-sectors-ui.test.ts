// @vitest-environment jsdom
// Every Member portal's "Sectors" (public/cw/js/sectors.js): the shared sector grid and the selected sector's panel, and one sector drawn
// with the SAME shared sector page component as the website (sector.js). The GUARDS: in the grid's panel, for EVERY sector the header button
// and no field card without its Contribute; on ONE sector's page (/dashboard/sectors/<sector>), for EVERY sector exactly ONE contribute
// button, the heading's (with the sector filled in), and no field button, not even on a card added later (the owner's one-button rule of
// 02-12-2026, the website's since 1.9.1, #103); a sector or field added later appears by itself.
import { beforeEach, describe, expect, it } from "vitest";
import { mount, fieldsOf } from "../public/cw/js/sectors.js";
import { missingButtons } from "../public/cw/js/fields.js";
import { DEMO_SECTORS } from "../scripts/build-contribution-workflow.mjs";

const settle = async () => { for (let i = 0; i < 8; i++) await new Promise((r) => setTimeout(r, 30)); };
let el: HTMLElement, handle: any = null;
const open = async (sectors: any[], slug = "") => {
  handle?.stop?.();
  document.body.innerHTML = '<main><div id="s"></div></main>';
  el = document.getElementById("s")!;
  handle = await mount(el, { adapter: { formConfig: async () => ({ sectors }), publicList: async () => ({ items: [] }) }, form: "https://site.example/contribute-now/", slug, basePath: "/dashboard/sectors", returnTo: "https://app.example/dashboard/sectors/x" });
  await settle();
};

beforeEach(() => { handle?.stop?.(); handle = null; document.body.innerHTML = ""; });

describe("the Sectors list: the sector grid and the selected sector's panel", () => {
  it("a card (a button) for every sector, a new sector appearing by itself; the panel's header button and a Contribute on every field", async () => {
    await open([...DEMO_SECTORS, { slug: "space-robots", name: "Space robots", robots: [{ slug: "rovers", name: "Rovers" }] }]);
    const cards = Array.from(el.querySelectorAll(".rv-sg-card"));
    expect(cards.map((c) => c.querySelector(".rv-sg-name")!.textContent)).toEqual([...DEMO_SECTORS.map((s: any) => s.name), "Space robots"]);
    expect(cards.every((c) => c.tagName === "BUTTON")).toBe(true);
    expect(cards[0].getAttribute("aria-pressed")).toBe("true");
    (cards.at(-1) as HTMLButtonElement).click(); await settle();
    expect(el.querySelector(".rv-pp-panel__title")!.textContent).toBe("Ideas for Space robots");
    const header = el.querySelectorAll(".rv-pp-panel .rv-contribute-btn--header");
    expect(header).toHaveLength(1);
    expect(new URL((header[0] as HTMLAnchorElement).href).searchParams.get("sector")).toBe("space-robots");
    const field = el.querySelector('.rv-pp-fieldcard[data-rv-field="rovers"] a') as HTMLAnchorElement;
    expect([new URL(field.href).searchParams.get("sector"), new URL(field.href).searchParams.get("field")]).toEqual(["space-robots", "rovers"]);
    expect((el.querySelector('.rv-pp-panel a[href="/dashboard/sectors/space-robots"]') as HTMLAnchorElement).textContent).toBe("Open the sector page");
  });
  it("EVERY sector's panel: one header button and no field without its Contribute button", async () => {
    await open(DEMO_SECTORS as any[]);
    for (const s of DEMO_SECTORS as any[]) {
      (el.querySelector(`.rv-sg-card[data-sector="${s.slug}"]`) as HTMLButtonElement).click(); await settle();
      expect(el.querySelectorAll(".rv-pp-panel .rv-contribute-btn--header"), s.slug).toHaveLength(1);
      expect(Array.from(el.querySelectorAll(".rv-pp-fieldcard")).filter((f) => !f.querySelector("a[href]")), s.slug).toEqual([]);
    }
  });
});

// every contribute button on one sector's page: the heading's, any field button (.rv-contribute-btn--field and its wrapper), and any
// visible "Contribute to this sector" wherever it is (so a button at the bottom of a card or of the page is counted too)
const contributeButtons = () => ({
  header: el.querySelectorAll(".rv-contribute-btn--header").length,
  all: el.querySelectorAll(".rv-contribute-btn").length,
  field: el.querySelectorAll(".rv-contribute-btn--field, .rv-contribute-field").length,
  named: Array.from(el.querySelectorAll("a, button")).filter((a) => /contribute to this sector/i.test(a.textContent || "")).length,
});
const ONE = { header: 1, all: 1, field: 0, named: 1 };

describe("one sector (the same component as the website): ONE contribute button, the heading's", () => {
  it("EVERY sector: exactly one contribute button, the heading's, with the sector filled in; every field card is there without a button; + Suggest a field stays", async () => {
    for (const s of DEMO_SECTORS as any[]) {
      await open(DEMO_SECTORS as any[], s.slug);
      expect(contributeButtons(), s.slug).toEqual(ONE);
      const header = new URL((el.querySelector(".rv-contribute-btn--header") as HTMLAnchorElement).href);
      expect([header.searchParams.get("sector"), header.searchParams.get("field")], s.slug).toEqual([s.slug, null]); // sector preselection kept
      expect(Array.from(el.querySelectorAll(".rv-sector-card[data-rv-field]")).map((c) => c.getAttribute("data-rv-field")), s.slug).toEqual(fieldsOf(s).map((f: any) => f.id));
      expect(missingButtons(document, { sector: s.slug, root: el }), s.slug).toHaveLength(fieldsOf(s).length); // no field has its button
      expect(el.querySelector(".rv-sector-suggest a")!.textContent).toBe("+ Suggest a field");
      expect(new URL((el.querySelector(".rv-sector-suggest a") as HTMLAnchorElement).href).searchParams.get("kind")).toBe("Suggestion");
    }
  });
  it("the demo's suggested and plugin-added fields are shown without a button; a long address and a wide table (scrolling inside its card)", async () => {
    await open(DEMO_SECTORS as any[], "agriculture-dairy");
    expect(el.querySelector('[data-rv-field-source="suggested"]')).not.toBeNull();
    expect(el.querySelector('[data-rv-field-source="plugin"]')).not.toBeNull();
    expect(el.querySelector('[data-rv-field-source="suggested"] .rv-contribute-btn, [data-rv-field-source="plugin"] .rv-contribute-btn')).toBeNull();
    expect(contributeButtons()).toEqual(ONE);
    expect(el.querySelector("table")!.parentElement!.classList.contains("rv-table-scroll")).toBe(true);
  });
  it("the app's data (no ready-made fields): an About card and one card per robot type from Sector Forms, none with a button; the heading's button names no field", async () => {
    const s = { slug: "healthcare", name: "Healthcare", robots: [{ slug: "pharmacy-robots", name: "Pharmacy robots" }, { slug: "delivery-robots", name: "Delivery robots" }] };
    await open([s], "healthcare");
    expect(Array.from(el.querySelectorAll(".rv-sector-card[data-rv-field]")).map((f) => f.getAttribute("data-rv-field"))).toEqual(["about-this-sector", "pharmacy-robots", "delivery-robots"]);
    expect(contributeButtons()).toEqual(ONE);
    const h = new URL((el.querySelector(".rv-contribute-btn--header") as HTMLAnchorElement).href);
    expect([h.searchParams.get("sector"), h.searchParams.get("field"), h.searchParams.get("return_to")]).toEqual(["healthcare", null, "https://app.example/dashboard/sectors/x"]);
  });
  it("the field buttons never come back: a card added later (a plugin, a script) and a page change leave the heading's button the only one", async () => {
    const s = { slug: "healthcare", name: "Healthcare", robots: [{ slug: "pharmacy-robots", name: "Pharmacy robots" }] };
    await open([s], "healthcare");
    const added = document.createElement("section");
    added.className = "rv-sector-card"; added.setAttribute("data-rv-field", "lab-robots"); added.innerHTML = "<h2>Lab robots</h2><p>Added later.</p>";
    el.querySelector(".rv-fields-root")!.appendChild(added);
    el.ownerDocument.dispatchEvent(new Event("rv:fields-changed"));
    await settle();
    expect(contributeButtons()).toEqual(ONE);
    expect(el.querySelector('[data-rv-field="lab-robots"]')).not.toBeNull();
  });
  it("an unknown sector says so", async () => {
    await open(DEMO_SECTORS as any[], "no-such-sector");
    expect(el.textContent).toContain("We could not find that sector.");
  });
});
