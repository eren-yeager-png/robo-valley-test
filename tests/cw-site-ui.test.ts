// @vitest-environment jsdom
// Phase 4 screens with the demo's mock data: publishing from the Admin Approval Dashboard (in progress, Published, Publication Failed,
// Retry Publish) and the public Community Ideas page (sector order, "Other ideas", the empty state, the SAME card as the preview).
import { beforeEach, describe, expect, it } from "vitest";
import { mount as mountAdmin } from "../public/cw/js/admin.js";
import { EMPTY_TITLE, LOAD_FAILED, mount as mountSite } from "../public/cw/js/site.js";
import { MockAdapter } from "../public/cw/js/api.js";
import { seed } from "../public/cw/js/demo-seed.js";
import { renderPublicCard } from "../public/cw/js/card.js";
import { toPublicRecord } from "../public/cw/js/rules.js";
import { MESSAGES } from "../public/cw/js/lists.js";
import { DEMO_SECTORS } from "../scripts/build-contribution-workflow.mjs";

const settle = async () => { for (let i = 0; i < 20; i++) await new Promise((r) => setTimeout(r, 0)); };
let el: HTMLElement, mock: MockAdapter;
const q = (s: string) => el.querySelector(s) as HTMLElement;
const click = async (t: Element | null) => { (t as HTMLElement).click(); await settle(); };
const item = (title: string) => Array.from(el.querySelectorAll(".cw-item")).find((b) => b.textContent!.includes(title)) as HTMLElement;
const setUp = async (seeded = true) => {
  document.body.innerHTML = '<div class="rv"><div class="adm"><div id="x"></div></div></div>';
  el = document.getElementById("x")!;
  mock = new MockAdapter({ sectors: DEMO_SECTORS, publishDelay: 0 });
  if (seeded) await seed(mock);
};

describe("publishing from the Admin Approval Dashboard", () => {
  beforeEach(async () => { await setUp(); await mountAdmin(el, { adapter: mock.as("admin"), demoFailToggle: mock }); await settle(); });
  const previewAndClose = async () => { await click(q('[data-act="preview"]')); await click(document.querySelector('[data-x="done"]')); };

  it("Publish: Published successfully, verified in the sector; the card is on the public page", async () => {
    await click(item("Add cost band")); await previewAndClose();
    await click(q('[data-act="publish"]'));
    expect(q(".cw-detail .rv-badge").textContent).toBe("Published");
    expect(el.textContent).toMatch(/Published successfully on .+\. Verified on the public website in the Agriculture & Dairy section\./);
    expect((await mock.publicList()).items.some((r: any) => r.title.startsWith("Add cost band"))).toBe(true);
    expect(el.querySelector('[data-act="publish"]')).toBeNull(); // nothing more to decide
  });
  it("a failure shows the error and Retry Publish; the public page is unchanged; the retry publishes exactly one card", async () => {
    await click(item("Add cost band")); await previewAndClose();
    const before = (await mock.publicList()).items.length;
    const toggle = q("[data-demo-fail]") as HTMLInputElement; toggle.checked = true; toggle.dispatchEvent(new Event("change"));
    await click(q('[data-act="publish"]'));
    expect(q(".cw-detail .rv-badge").textContent).toBe("Publication Failed");
    expect(el.textContent).toContain("Nothing was changed on the public website. You can safely retry; it will not create a duplicate.");
    expect((await mock.publicList()).items.length).toBe(before);
    expect(q('[data-act="publish"]').textContent).toBe("Retry Publish");
    expect((q('[data-act="publish"]') as HTMLButtonElement).disabled).toBe(false); // this version was previewed
    await click(q('[data-act="publish"]'));
    expect(q(".cw-detail .rv-badge").textContent).toBe("Published");
    expect((await mock.publicList()).items.length).toBe(before + 1);
  });
  it("shows the in-progress notice while publishing, and never Published before the site confirms", async () => {
    mock.publishDelay = 50;
    await click(item("Add cost band")); await previewAndClose();
    (q('[data-act="publish"]') as HTMLButtonElement).click();
    await new Promise((r) => setTimeout(r, 5));
    expect(el.textContent).toContain("Publishing to the website and refreshing the page… Status will change only after the website confirms.");
    expect(q(".cw-detail .rv-badge").textContent).toBe("Publication In Progress");
    await new Promise((r) => setTimeout(r, 120)); await settle();
    expect(q(".cw-detail .rv-badge").textContent).toBe("Published");
  });
});

describe("Community Ideas", () => {
  it("groups by sector in Sector Forms' order, Not sure last as Other ideas; each card is the preview's card with its date", async () => {
    await setUp();
    await mountSite(el, { adapter: mock }); await settle();
    expect(q(".rv-site-head h2").textContent).toBe("RoboValley – Community Ideas");
    expect(q(".rv-site-head p").textContent).toBe("Public website. Only contributions an Admin has published appear here.");
    expect(Array.from(el.querySelectorAll(".rv-sector h3")).map((h) => h.textContent)).toEqual(["Healthcare", "Other ideas"]);
    const pub = (await mock.publicList()).items[0];
    expect(el.innerHTML).toContain(renderPublicCard(pub));
    expect(el.textContent).toMatch(/Published \d/);
    expect(el.textContent).not.toMatch(/Smart Irrigation|Medicine reminder|robot arm kit|Sorting robot/); // never drafts, pending or failed
  });
  it("the card on the site is exactly the card the Publish Preview showed", async () => {
    await setUp();
    const it = (await mock.detail(mock.items.find((x: any) => x.status === "published")!.id)).item;
    const fromPreview = renderPublicCard(toPublicRecord({ ...it, version: it.versions.length }, { sectors: DEMO_SECTORS, version: it.versions.length }));
    const live = (await mock.publicList()).items.find((r: any) => r.id === it.id);
    expect(renderPublicCard(live)).toBe(fromPreview);
  });
  it("plugin 1.6.0: the portal's sector grid on top (All sectors + one card per sector with ideas); a card shows that sector only", async () => {
    await setUp();
    await mountSite(el, { adapter: mock }); await settle();
    const cards = Array.from(el.querySelectorAll(".rv-sg-card")) as HTMLButtonElement[];
    expect(cards.map((c) => c.querySelector(".rv-sg-name")!.textContent)).toEqual(["All sectors", "Healthcare", "Other ideas"]);
    expect(cards[0].getAttribute("aria-pressed")).toBe("true");
    cards[1].click(); await settle();
    expect(Array.from(el.querySelectorAll(".rv-sector h3")).map((h) => h.textContent)).toEqual(["Healthcare"]);
    expect((el.querySelector('.rv-sg [data-sector="healthcare"]') as HTMLElement).getAttribute("aria-pressed")).toBe("true");
    (el.querySelector('.rv-sg [data-sector=""]') as HTMLElement).click(); await settle();
    expect(Array.from(el.querySelectorAll(".rv-sector h3")).map((h) => h.textContent)).toEqual(["Healthcare", "Other ideas"]);
  });
  it("shows the clean empty state when nothing is published (a calm card, no staff note)", async () => {
    await setUp(false);
    await mountSite(el, { adapter: mock }); await settle();
    expect(el.querySelector(".rv-empty-state[data-empty]")).not.toBeNull();
    expect(q(".rv-empty-state__title").textContent).toBe(EMPTY_TITLE);
    expect(q(".rv-empty").textContent).toBe(MESSAGES.publicEmpty);
    expect(el.textContent).not.toMatch(/Moderator drafts|pending requests/);
  });
  // The real cause behind "Community Ideas is not available right now. Please try again later.": the app answers 503 NOT_SET_UP
  // because the ideas' tables (migration 027) are missing. That is not a passing outage, so the page no longer says "try again later".
  const failing = (status: number, error: string) => ({ publicList: async () => { throw Object.assign(new Error("x"), { status, error, message: "The contribution workflow is not set up yet." }); }, formConfig: async () => ({ sectors: [] }) });
  it("not set up on this database (503 NOT_SET_UP): visitors see the same clean empty state, never an error or \"try again later\"", async () => {
    await setUp(false);
    await mountSite(el, { adapter: failing(503, "NOT_SET_UP") }); await settle();
    expect(q(".rv-empty-state__title").textContent).toBe(EMPTY_TITLE);
    expect(el.querySelector('[role="alert"]')).toBeNull();
    expect(el.textContent).not.toMatch(/not available|try again later|not set up|developer/i);
  });
  it("on the admin page the administrator also reads, in plain words, that it is not set up yet", async () => {
    await setUp(false);
    await mountSite(el, { adapter: failing(503, "NOT_SET_UP"), admin: true }); await settle();
    expect(q("[data-not-set-up]").textContent).toBe("Community Ideas is not set up yet. Contact your developer.");
    expect(q(".rv-empty-state__title").textContent).toBe(EMPTY_TITLE);
    expect(el.textContent).not.toMatch(/migration|027/);
  });
  it("any other failure says the page could not be loaded (a real error, shown as one)", async () => {
    await setUp(false);
    await mountSite(el, { adapter: failing(500, "SERVER_ERROR") }); await settle();
    expect(q('[role="alert"]').textContent).toBe(LOAD_FAILED);
    expect(el.querySelector(".rv-empty-state")).toBeNull();
  });
});
