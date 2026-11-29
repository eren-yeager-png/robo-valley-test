// @vitest-environment jsdom
// Contribution Portal, Phase C: the Plugins page (public/cw/js/plugins-admin.js), with the demo's data (the same methods as the app's
// adapter) and an empty list. Plugin name + version, description, sectors affected, fields added, the Enabled switch, Details,
// Uninstall with a confirmation that says contributions are kept; disabling hides the plugin's fields from members.
import { beforeEach, describe, expect, it } from "vitest";
import { mount, EMPTY, TITLE } from "../public/cw/js/plugins-admin.js";
import { MockAdapter } from "../public/cw/js/api.js";
import { seed } from "../public/cw/js/demo-seed.js";
import { createDemoPortal } from "../public/cw/js/demo-portal.js";
import { DEMO_SECTORS } from "../scripts/build-contribution-workflow.mjs";

const settle = async () => { for (let i = 0; i < 20; i++) await new Promise((r) => setTimeout(r, 0)); };
let el: HTMLElement, mock: MockAdapter, data: ReturnType<typeof createDemoPortal>;
const $ = (s: string) => el.querySelector(s) as HTMLElement;
const $$ = (s: string) => Array.from(el.querySelectorAll(s)) as HTMLElement[];
const click = async (sel: string | Element) => { ((typeof sel === "string" ? document.querySelector(sel) : sel) as HTMLElement).click(); await settle(); };

beforeEach(async () => {
  document.body.innerHTML = '<div class="rv"><div class="adm"><div id="m"></div></div></div>';
  el = document.getElementById("m")!;
  mock = new MockAdapter({ sectors: DEMO_SECTORS, publishDelay: 0 });
  await seed(mock);
  data = createDemoPortal(mock, { plugins: { "local-dealers": "Acme Dealer Directory" } });
});

describe("Plugins (Admin)", () => {
  it("lists each plugin: name and version, description, sectors affected, fields added, Enabled switch, Details and Uninstall", async () => {
    await mount(el, { adapter: data.as("admin") });
    await settle();
    expect($(".rv-pp-head h1, .rv-pp-head h2").textContent).toBe(TITLE);
    expect($$("thead th").map((t) => t.textContent)).toEqual(["Plugin", "Description", "Sectors affected", "Fields added", "Enabled", "Actions"]);
    const row = $('tr[data-plugin="acme-dealer-directory"]');
    expect(row.textContent).toContain("Acme Dealer Directory");
    expect(row.textContent).toContain("Version 1.2.0");
    expect(row.textContent).toContain("Agriculture & Dairy");
    expect(row.querySelector('[role="switch"]')!.getAttribute("aria-checked")).toBe("true");
  });
  it("Disable hides the plugin's fields from members (the form no longer offers them); Enable brings them back", async () => {
    await mount(el, { adapter: data.as("admin") });
    await settle();
    const offered = () => ((mock.sectors.find((s: any) => s.slug === "agriculture-dairy") as any).robots || []).map((r: any) => r.slug);
    await click('[data-toggle="acme-dealer-directory"]');
    expect($('[data-toggle="acme-dealer-directory"]').getAttribute("aria-checked")).toBe("false");
    expect(document.querySelector(".rv-pp-toast")!.textContent).toMatch(/disabled: 1 field switched off for members/);
    expect(offered()).not.toContain("local-dealers");
    await click('[data-toggle="acme-dealer-directory"]');
    expect($('[data-toggle="acme-dealer-directory"]').getAttribute("aria-checked")).toBe("true");
    expect(offered()).toContain("local-dealers");
  });
  it("Details shows each field, its sector and state; Uninstall asks first, says contributions are kept, then archives", async () => {
    await mount(el, { adapter: data.as("admin") });
    await settle();
    await click('[data-details="acme-dealer-directory"]');
    const dr = document.querySelector(".rv-pp-drawer") as HTMLElement;
    expect(dr.textContent).toContain("Local dealers and service centres");
    expect(dr.textContent).toContain("never publish");
    (dr.querySelector(".rv-pp-close, [data-x='close']") as HTMLElement | null)?.click(); await settle();
    await click('[data-uninstall="acme-dealer-directory"]');
    const dlg = document.querySelector(".rv-dlg") as HTMLElement;
    expect(dlg.textContent).toMatch(/every contribution is kept/i);
    (dlg.querySelector('[data-x="ok"]') as HTMLButtonElement).click(); await settle();
    expect($('tr[data-plugin="acme-dealer-directory"]').textContent).toContain("Uninstalled");
    expect(($('[data-uninstall="acme-dealer-directory"]') as HTMLButtonElement).disabled).toBe(true);
    // the switch brings it back
    await click('[data-toggle="acme-dealer-directory"]');
    expect(Array.from(document.querySelectorAll(".rv-pp-toast")).pop()!.textContent).toMatch(/enabled: 1 field back for members/); // the newest message
    expect($('[data-toggle="acme-dealer-directory"]').getAttribute("aria-checked")).toBe("true");
  });
  it("says when WordPress keeps the fields off although the switch is on", async () => {
    const one = { key: "kit", name: "Kit", version: "1.0.0", description: "", enabled: false, state: "hidden", wpState: "inactive", adminState: "on", uninstalledAt: null,
      installedAt: "2026-11-01T10:00:00.000Z", updatedAt: "2026-11-02T10:00:00.000Z", sectors: [], counts: { created: 0, skipped: 0, hidden: 1, archived: 0 }, fields: [] };
    await mount(el, { adapter: { plugins: async () => ({ plugins: [one], syncConfigured: true }) } });
    await settle();
    expect($('[data-toggle="kit"]').getAttribute("aria-checked")).toBe("true");
    expect($('tr[data-plugin="kit"]').textContent).toContain("Deactivated in WordPress: its fields stay hidden until it is activated there.");
  });
  it("empty: \"No plugins installed.\"; Moderators cannot open it", async () => {
    await mount(el, { adapter: { plugins: async () => ({ plugins: [], syncConfigured: true }) } });
    await settle();
    expect($(".rv-pp-empty").textContent).toBe(EMPTY);
    document.body.innerHTML = '<div id="m2"></div>';
    el = document.getElementById("m2")!;
    await mount(el, { adapter: data.as("moderator") });
    await settle();
    expect(el.querySelector(".cw-n-err")).not.toBeNull();
  });
});
