// @vitest-environment jsdom
// The WordPress plugin "RoboValley Contribution (v2)": the owner's form wired to the app API. The network is faked; nothing real is
// contacted. The PHP side is checked statically here (the switch, the pages, no storage, no secrets) and was run on a local test site.
import { createHash } from "node:crypto";
import { readFileSync } from "node:fs";
import { join } from "node:path";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { validateContributeReturn } from "../src/lib/contributeReturnTo";

const DIR = join(__dirname, "..", "frontend", "wordpress", "plugins", "rv-contribution-v2");
const MARKUP = readFileSync(join(DIR, "assets", "rv-contribution-v2.html"), "utf8");
const SCRIPT = readFileSync(join(DIR, "assets", "rv-contribution-v2.js"), "utf8");
const PHP = readFileSync(join(DIR, "rv-contribution-v2.php"), "utf8");
const CSS = readFileSync(join(DIR, "assets", "rv-contribution-v2.css"), "utf8");
const BASE = "https://app.example.test";
// 0.1.17: a reviewer is sent on through the TOP window to the app's /contribute (which opens Moderation) before anything shows; jsdom
// cannot navigate, so these copies of the script record the address and wait 20 ms (or 400 ms) instead of 3 s for the fallback note
const REVIEWER = SCRIPT.replace("window.top.location.replace( to );", "window.__rvNav = to;").replace("}, 3000 );", "}, 20 );");
const REVIEWER_SLOW = REVIEWER.replace("}, 20 );", "}, 400 );");
const flush = async (n = 20) => { for (let i = 0; i < n; i++) await new Promise((r) => setTimeout(r, 0)); };
const reply = (body: unknown, status = 200) => ({ ok: status < 400, status, json: async () => body }) as Response;
const q = <T extends Element = HTMLElement>(s: string) => document.querySelector(s) as unknown as T;
const field = (name: string) => (q<HTMLFormElement>("#contribute").elements as any)[name] as HTMLInputElement;
type Call = { path: string; method: string; body: any };
let calls: Call[];
const MINE = { success: true, contributor: true, counts: {}, items: [
  { id: 7, title: "Waiting one", status: "pending_review", statusLabel: "Pending review", sectors: [{ slug: "agriculture-dairy", name: "Agriculture & Dairy" }], note: null },
  { id: 8, title: "Live one", status: "published", statusLabel: "Published", sectors: [{ slug: "agriculture-dairy", name: "Agriculture & Dairy" }], note: null },
  { id: 9, title: "Not this time", status: "rejected", statusLabel: "Not accepted", sectors: [], note: "This reads as an advert." },
] };
const SECTORS = { success: true, sectors: [{ slug: "agriculture-dairy", name: "Agriculture & Dairy" }, { slug: "education", name: "Education" }] };
function routes(extra: (c: Call) => Response | undefined = () => undefined, me: unknown = { role: "user", firstName: "Asha", stakeholder: "Teacher / lab in-charge" }) {
  return (c: Call) => extra(c) ?? (c.path === "/api/auth/me" ? reply(me) : c.path === "/api/contributions/sectors" ? reply(SECTORS) : c.path === "/api/contributions/mine" ? reply(MINE) : undefined);
}
async function run(r: (c: Call) => Response | undefined, base: string | null = BASE, script = SCRIPT, markup = MARKUP) {
  document.body.innerHTML = markup;
  (window as any).RoboValleyApi = base === null ? undefined : { base };
  calls = [];
  (window as any).fetch = vi.fn(async (u: string, o: any = {}) => {
    const body = o.body instanceof FormData ? Object.fromEntries((o.body as FormData).entries()) : o.body ? JSON.parse(o.body) : undefined;
    const c = { path: String(u).replace(BASE, ""), method: o.method ?? "GET", body };
    expect(String(u).startsWith(BASE), String(u)).toBe(true); // only the app is ever contacted
    expect(o.credentials).toBe("include");
    calls.push(c);
    return r(c) ?? reply({ success: false }, 404);
  });
  (0, eval)(script);
  await flush();
}
const typeBox = (value: string) => q<HTMLInputElement>(`#type-choices input[value="${value}"]`);
function chooseType(value: string) { const b = typeBox(value); b.checked = true; b.dispatchEvent(new Event("change", { bubbles: true })); }
function fillValid(type = "problem") {
  chooseType(type);
  field("title").value = "Weekend robotics club";
  field("description").value = "A free weekend club where students build simple robots.";
  const projects = q<HTMLInputElement>('#choices input[value="Projects"]'); projects.checked = true; projects.dispatchEvent(new Event("change"));
  q<HTMLInputElement>('#sector-choices input[value="education"]').checked = true;
}
function addLink(type: string, url: string, gist: string) {
  const panel = Array.from(document.querySelectorAll(".category-details")).find((p) => !(p as HTMLFieldSetElement).hidden)!;
  (panel.querySelector(".add") as HTMLButtonElement).click();
  const row = panel.querySelector(".references")!.lastElementChild!;
  (row.querySelector("select") as HTMLSelectElement).value = type;
  (row.querySelector("[name=referenceUrl]") as HTMLInputElement).value = url;
  (row.querySelector("[name=referenceGist]") as HTMLInputElement).value = gist;
  return panel;
}
const submit = async () => { q<HTMLFormElement>("#contribute").dispatchEvent(new Event("submit", { cancelable: true })); await flush(); };
const PNG = new Uint8Array([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a, 0, 0, 0, 13]);
async function choosePhoto(bytes: Uint8Array, name: string, size?: number) {
  const input = q<HTMLInputElement>("#photo-file");
  const file = new File([bytes as unknown as BlobPart], name);
  if (size) Object.defineProperty(file, "size", { value: size });
  (file as any).slice = () => ({ arrayBuffer: async () => bytes.buffer.slice(0, 16) });
  Object.defineProperty(input, "files", { value: [file], configurable: true });
  input.dispatchEvent(new Event("change"));
  await flush();
}

let setItem: ReturnType<typeof vi.spyOn>;
beforeEach(() => { setItem = vi.spyOn(Storage.prototype, "setItem"); });
afterEach(() => { document.body.innerHTML = ""; vi.restoreAllMocks(); expect(setItem).not.toHaveBeenCalled(); });

describe("signed out, signed in, not configured", () => {
  it("signed out: shows the Sign In / Sign Up box only, and asks the app nothing else", async () => {
    await run(routes(undefined, { role: null, firstName: null, stakeholder: null }));
    expect(q("#guest").hidden).toBe(false); expect(q("#member-area").hidden).toBe(true);
    expect(calls.map((c) => c.path)).toEqual(["/api/auth/me"]);
    expect(document.body.innerHTML).not.toMatch(/registration|Create Demo Profile|demo member/i); // the simulation is gone
  });
  it("without the app address it says the form is not available and contacts nothing", async () => {
    await run(routes(), null);
    expect(q("#rv-c2-unavailable").hidden).toBe(false); expect(calls).toEqual([]);
  });
  it("signed in: first name, the stakeholder category from the profile, the sectors from the app, and My Contributions with real statuses", async () => {
    await run(routes());
    expect(q("#member-area").hidden).toBe(false);
    expect(q("#member-name").textContent).toBe("Asha");
    expect(q("#stakeholder").textContent).toBe("Teacher / lab in-charge");
    expect(Array.from(document.querySelectorAll("#sector-choices input")).map((i) => (i as HTMLInputElement).value)).toEqual(["agriculture-dairy", "education"]);
    const rows = Array.from(document.querySelectorAll("#history li")).map((li) => li.textContent);
    expect(rows[0]).toBe("Waiting one · Agriculture & Dairy · Pending review");
    expect(rows[1]).toContain("Published"); expect(rows[2]).toContain("Not accepted"); expect(rows[2]).toContain("This reads as an advert.");
    expect(q("#empty").hidden).toBe(true);
  });
});

describe("the owner's form: limits and messages", () => {
  it("keeps the owner's limits (title 120, description 1,200) and shows the server minimums as hints", async () => {
    await run(routes());
    expect(field("title").maxLength).toBe(120); expect(field("description").maxLength).toBe(1200);
    expect(q("#rv-c2-title-hint").textContent).toBe("At least 5 characters.");
    expect(q("#rv-c2-description-hint").textContent).toBe("At least 10 characters.");
  });
  it("refuses a short title, a short description, no category, a bad link, no sector, and too much text, with plain messages; nothing is sent", async () => {
    await run(routes());
    await submit(); expect(typeBox("problem").validationMessage).toBe("Choose what you would like to share."); // 0.1.10: the type comes first
    chooseType("improve"); expect(typeBox("problem").validationMessage).toBe("");
    await submit(); expect(field("title").validationMessage).toBe("Give it a title of at least 5 characters.");
    field("title").value = "Weekend robotics club"; await submit(); expect(field("description").validationMessage).toBe("Tell us a little more (at least 10 characters).");
    field("description").value = "A free weekend club for students."; await submit();
    expect(q<HTMLInputElement>('#choices input[value="Projects"]').validationMessage).toBe("Select at least one directory category.");
    const p = q<HTMLInputElement>('#choices input[value="Projects"]'); p.checked = true; p.dispatchEvent(new Event("change"));
    const panel = addLink("Website", "ftp://nope", "Club page");
    await submit(); expect((panel.querySelector("[name=referenceUrl]") as HTMLInputElement).validationMessage).toBe("Enter a link beginning with https:// or http://.");
    (panel.querySelector("[name=referenceUrl]") as HTMLInputElement).value = "https://example.org/club"; await submit();
    expect(q<HTMLInputElement>("#sector-search").validationMessage).toBe("Choose at least one sector.");
    expect(q("#sector-panel").hidden).toBe(false); // the list opens so the message is next to the sectors
    q<HTMLInputElement>('#sector-choices input[value="education"]').checked = true;
    (panel.querySelector("[name=remarks]") as HTMLTextAreaElement).value = "x".repeat(1990); await submit();
    expect(field("description").validationMessage).toMatch(/too long together \(2000 characters at most\)/);
    expect(calls.filter((c) => c.method !== "GET")).toEqual([]);
  });
  it("contact (0.1.7): no name, email or mobile fields and no 'Only you can see these' text; one box, unticked by default", async () => {
    await run(routes());
    for (const n of ["contactName", "contactEmail", "contactPhone", "shareWithModerators"]) expect(field(n), n).toBeUndefined();
    expect(MARKUP).not.toContain("Only you can see these"); expect(MARKUP).not.toContain("Optional, private");
    expect(field("shareContact").type).toBe("checkbox");
    expect(field("shareContact").checked).toBe(false);
    expect(field("shareContact").parentElement!.textContent).toBe("Let moderators contact me using my profile details");
  });
});

describe("photos: up to 3, JPG or PNG from the bytes, 4 MB, described", () => {
  it("refuses a GIF, a 5 MB file and a fourth photo; a photo needs a description before sending", async () => {
    await run(routes());
    // 0.1.18 wording (the brief's); with the shared error display loaded it is shown at the Photos field (tests/contribute-form-errors.test.ts)
    await choosePhoto(new Uint8Array([0x47, 0x49, 0x46, 0x38, 0x39, 0x61]), "anim.gif"); expect(q<HTMLInputElement>("#photo-file").validationMessage).toBe("Only JPG or PNG files are allowed (max 4 MB)");
    await choosePhoto(PNG, "big.png", 5 * 1024 * 1024); expect(q<HTMLInputElement>("#photo-file").validationMessage).toBe("Only JPG or PNG files are allowed (max 4 MB)");
    for (const n of [1, 2, 3]) await choosePhoto(PNG, `p${n}.png`);
    expect(q("#photo-count").textContent).toBe("3 of 3 photos"); expect(q<HTMLInputElement>("#photo-file").disabled).toBe(true);
    fillValid(); await submit();
    expect((document.querySelector("#photos [name=photoAlt]") as HTMLInputElement).validationMessage).toBe("Describe the photo in a few words (for people who cannot see it).");
    expect(calls.filter((c) => c.method !== "GET")).toEqual([]);
  });
});

describe("sending: pending only, through the app", () => {
  it("creates the draft (with the contact box), uploads the photo, submits; the categories and links are folded into the description; then thanks and refreshes", async () => {
    await run(routes((c) => c.method === "POST" && c.path === "/api/contributions" ? reply({ success: true, id: 42, status: "draft" }, 201)
      : c.path === "/api/contributions/42/photos" ? reply({ success: true, photo: { id: 1 } }, 201)
      : c.path === "/api/contributions/42/submit" ? reply({ success: true, id: 42, status: "pending_review" }) : undefined));
    fillValid();
    const panel = addLink("Website", "https://example.org/club", "Club page with photos");
    (panel.querySelector("[name=remarks]") as HTMLTextAreaElement).value = "Runs on\nSaturdays";
    await choosePhoto(PNG, "club.png");
    (document.querySelector("#photos [name=photoAlt]") as HTMLInputElement).value = "Students building a robot";
    field("shareContact").checked = true;
    await submit();
    expect(calls.filter((c) => c.method !== "GET").map((c) => `${c.method} ${c.path}`)).toEqual([
      "POST /api/contributions", "POST /api/contributions/42/photos", "POST /api/contributions/42/submit"]); // no contact call any more
    const create = calls.find((c) => c.method === "POST" && c.path === "/api/contributions")!.body;
    expect(create).toMatchObject({ type: "problem", typeChosen: true, sectors: ["education"], title: "Weekend robotics club", role: "Teacher / lab in-charge", district: "", website: "", shareContact: true });
    expect(create.description).toBe("A free weekend club where students build simple robots.\n\nDirectory categories: Projects\n[Projects] Remarks: Runs on Saturdays\n[Projects] Link 1 (Website): https://example.org/club - Club page with photos");
    expect(calls.find((c) => c.path.endsWith("/photos"))!.body.alt).toBe("Students building a robot");
    expect(q("#message").textContent).toMatch(/sent for review\. It stays pending and is not public until it is approved/);
    expect(field("title").value).toBe(""); expect(q("#photo-count").textContent).toBe("0 of 3 photos");
    expect(calls.filter((c) => c.path === "/api/contributions/mine").length).toBe(2); // refreshed after sending
  });
  it("a duplicate answer from the app is shown as a friendly message on the title; the draft is kept and the next try edits it", async () => {
    let n = 0;
    await run(routes((c) => c.method === "POST" && c.path === "/api/contributions" ? reply({ success: true, id: 50, status: "draft" }, 201)
      : c.method === "PATCH" && c.path === "/api/contributions/50" ? reply({ success: true, id: 50, status: "draft" })
      : c.path === "/api/contributions/50/submit" ? (++n === 1 ? reply({ success: false, error: "DUPLICATE", message: "Something with the same title is already waiting or published in this sector. Please check it, or give yours a clearer title.", fieldErrors: { title: "This title is already used in this sector." } }, 409) : reply({ success: true, id: 50, status: "pending_review" })) : undefined));
    fillValid(); await submit();
    expect(q("#message").textContent).toMatch(/already waiting or published in this sector.*Your draft is saved/);
    expect(field("title").validationMessage).toBe("This title is already used in this sector.");
    field("title").value = "Weekend robotics club for girls"; await submit();
    expect(calls.filter((c) => c.method !== "GET").map((c) => `${c.method} ${c.path}`)).toEqual(["POST /api/contributions", "POST /api/contributions/50/submit", "PATCH /api/contributions/50", "POST /api/contributions/50/submit"]);
    expect(q("#message").textContent).toMatch(/sent for review/);
  });
  it("signing out calls the app and shows the Sign In box again", async () => {
    await run(routes((c) => c.path === "/api/auth/logout" ? reply({ success: true }) : undefined));
    q<HTMLButtonElement>("#sign-out").click(); await flush();
    expect(calls.some((c) => c.method === "POST" && c.path === "/api/auth/logout")).toBe(true);
    expect(q("#guest").hidden).toBe(false); expect(q("#member-area").hidden).toBe(true);
  });
});

describe("the WordPress side (static)", () => {
  it("the switch: only an explicit true turns it on; only the listed pages; the Contact page can never be switched", () => {
    expect(PHP).toContain("defined( 'RV_CONTRIBUTION_V2' ) && true === RV_CONTRIBUTION_V2");
    expect(PHP).toContain("'contribute-now,contribution,contributor'"); // 0.1.2: the form page /contribute-now/ is the default and comes first
    expect(PHP).toContain("array( 'contact-us', 'contact' )");
    expect(PHP).toMatch(/add_filter\(\s*'the_content'[\s\S]*PHP_INT_MAX/);
    expect(PHP).toContain("if ( ! rv_c2_enabled() ) {\n\t\t\treturn '';"); // the shortcode also stays empty while off
  });
  it("stores nothing and holds no secrets: no options, no database, no cookies, no browser storage, no keys or real addresses", () => {
    expect(PHP).not.toMatch(/update_option|add_option|\$wpdb|setcookie|set_transient|wp_insert_post|wp_remote_/);
    expect(SCRIPT).not.toMatch(/localStorage|sessionStorage|indexedDB|document\.cookie/);
    for (const s of [PHP, SCRIPT, MARKUP, CSS]) expect(s).not.toMatch(/sk_live|npg_|AKIA|BEGIN (RSA|PRIVATE)|postgres(ql)?:\/\/|password\s*[:=]/i);
    expect(PHP + SCRIPT + MARKUP).not.toMatch(/techytree\.in|vercel\.app|neon\.tech/);
  });
  it("the styles are scoped to the form so the rest of the page cannot change", () => {
    const rules = CSS.replace(/\/\*[\s\S]*?\*\//g, "").split("}").map((r) => r.trim()).filter(Boolean);
    for (const r of rules) { const sel = r.split("{")[0]!.replace(/@media\([^)]*\)\s*/, "").trim(); if (sel) expect(sel.split(",").every((s) => s.trim().startsWith(".rv-c2")), sel).toBe(true); }
  });
  it("markup has no inline script and only one main area (the theme's)", () => {
    expect(MARKUP).not.toMatch(/<script|<main|<header/);
  });
});

describe("?sector= preselects sectors (the Contribute to this sector link)", () => {
  const ticked = () => Array.from(document.querySelectorAll<HTMLInputElement>('#sector-choices input[name="sector"]')).filter((i) => i.checked).map((i) => i.value);
  const at = async (search: string) => { history.replaceState(null, "", "/contribution/" + search); await run(routes()); };
  afterEach(() => history.replaceState(null, "", "/"));
  it("ticks the named sector, or several, and nothing else", async () => {
    await at("?sector=education"); expect(ticked()).toEqual(["education"]);
    await at("?sector=agriculture-dairy,education"); expect(ticked()).toEqual(["agriculture-dairy", "education"]);
  });
  it("ignores unknown names, markup, too-long values and other parameters; ticks nothing without the parameter", async () => {
    await at("?sector=nope"); expect(ticked()).toEqual([]);
    await at("?sector=%3Cimg%20src=x%3E"); expect(ticked()).toEqual([]);
    await at("?sector=Education"); expect(ticked()).toEqual([]);
    await at("?other=education"); expect(ticked()).toEqual([]);
    await at(""); expect(ticked()).toEqual([]);
  });
  it("the ticked sector is what is sent", async () => {
    await at("?sector=education");
    chooseType("resource");
    field("title").value = "Weekend robotics club"; field("description").value = "A free weekend club where students build simple robots.";
    const p = q<HTMLInputElement>('#choices input[value="Projects"]'); p.checked = true; p.dispatchEvent(new Event("change"));
    await submit();
    const create = calls.find((c) => c.method === "POST" && c.path === "/api/contributions");
    expect(create?.body.sectors).toEqual(["education"]);
  });
  it("the plugin version moved to 0.1.21 so browsers fetch the new stylesheet (0.1.20's script, plus the shared text-wrapping rules)", () => {
    expect(PHP).toMatch(/Version: 0\.1\.21/); expect(PHP).toMatch(/RV_C2_VERSION = '0\.1\.21'/);
  });
  const chips = () => Array.from(document.querySelectorAll("#sector-chips .chip")).map((c) => c.firstChild!.textContent);
  const tick = (slug: string) => { const b = q<HTMLInputElement>(`#sector-choices input[value="${slug}"]`); b.checked = true; b.dispatchEvent(new Event("change", { bubbles: true })); };
  const fill = () => {
    chooseType("resource");
    field("title").value = "Weekend robotics club"; field("description").value = "A free weekend club where students build simple robots.";
    const p = q<HTMLInputElement>('#choices input[value="Projects"]'); p.checked = true; p.dispatchEvent(new Event("change"));
  };
  it("0.1.19: the link's sector is a chip in the normal list (no fixed line); more can be added, and all are sent, still marked as started from a sector page", async () => {
    await at("?sector=education");
    expect(q("#sector-picker").hidden).toBe(false); expect(q("#sector-fixed").hidden).toBe(true);
    expect(chips()).toEqual(["Education"]); // only the sector the member came from
    expect(document.querySelector("#sector-gone:not([hidden])")).toBeNull(); // an open sector: no "not open" message
    tick("agriculture-dairy");
    expect(chips()).toEqual(["Agriculture & Dairy", "Education"]);
    fill();
    await submit();
    const create = calls.find((c) => c.method === "POST" && c.path === "/api/contributions");
    expect(create?.body.sectors).toEqual(["agriculture-dairy", "education"]);
    expect(create?.body.fromSectorPage).toBe(true); // where it was started is still recorded
  });
  it("0.1.19: the general form (no ?sector=) chooses nothing and lists every open sector; it is not marked as started from a sector page", async () => {
    await at("");
    expect(ticked()).toEqual([]); expect(chips()).toEqual([]);
    expect(q("#sector-picker").hidden).toBe(false); expect(q("#sector-fixed").hidden).toBe(true);
    expect(Array.from(document.querySelectorAll<HTMLInputElement>('#sector-choices input[name="sector"]')).map((i) => i.value)).toEqual(["agriculture-dairy", "education"]);
    fill(); tick("education");
    await submit();
    expect(calls.find((c) => c.method === "POST" && c.path === "/api/contributions")?.body.fromSectorPage).toBe(false);
  });
  it("0.1.19: a sector that is not open keeps today's message and nothing else is chosen; once it is open, the same link chooses it", async () => {
    await at("?sector=healthcare");
    expect(ticked()).toEqual([]);
    expect(q("#sector-gone").hidden).toBe(false);
    expect(q("#sector-gone").textContent).toBe("The sector in the link you followed is not open for contributions right now, so none is chosen. Please choose a sector below.");
    const OPEN = { success: true, sectors: [...SECTORS.sectors, { slug: "healthcare", name: "Healthcare" }] };
    history.replaceState(null, "", "/contribution/?sector=healthcare");
    await run(routes((c) => (c.path === "/api/contributions/sectors" ? reply(OPEN) : undefined)));
    expect(ticked()).toEqual(["healthcare"]); expect(chips()).toEqual(["Healthcare"]);
    expect(document.querySelector("#sector-gone:not([hidden])")).toBeNull();
  });
  it("0.1.19: a problem found on Send keeps the chosen sector, an added one and everything typed; nothing is sent", async () => {
    await at("?sector=education");
    tick("agriculture-dairy");
    field("title").value = "Weekend robotics club"; // no type chosen: Send stops
    await submit();
    expect(ticked()).toEqual(["agriculture-dairy", "education"]); expect(field("title").value).toBe("Weekend robotics club");
    expect(calls.some((c) => c.method === "POST" && c.path === "/api/contributions")).toBe(false);
  });
  it("0.1.19: opening the page again with the same link (a refresh, back or forward) chooses the sector again", async () => {
    await at("?sector=education"); expect(chips()).toEqual(["Education"]);
    await at("?sector=education"); expect(chips()).toEqual(["Education"]);
  });
});

describe("Sign In and Sign Up keep the sector (0.1.3)", () => {
  // jsdom cannot navigate, so this copy of the script records the address instead of going there (only these two lines differ)
  const SPY = SCRIPT.replace(/location\.href = /g, "window.__rvNav = ");
  const signedOut = { role: null, firstName: null, stakeholder: null };
  const leave = async (search: string, button = "#sign-in") => {
    history.replaceState(null, "", "/contribute-now/" + search);
    await run(routes(undefined, signedOut), BASE, SPY);
    q<HTMLButtonElement>(button).click();
    const to = new URL((window as any).__rvNav);
    expect(to.origin).toBe(BASE);
    return { path: to.pathname, back: to.searchParams.get("returnTo") as string };
  };
  const page = () => `${location.origin}/contribute-now/`;
  afterEach(() => { history.replaceState(null, "", "/"); delete (window as any).__rvNav; });
  it("0.1.11: a robot card's link keeps its robot with its one sector, and the app accepts exactly that", async () => {
    const r = await leave("?sector=agriculture-dairy&robot=milking-robots");
    expect(r.back).toBe(page() + "?sector=agriculture-dairy&robot=milking-robots");
    expect(validateContributeReturn(r.back, location.origin, "/contribute-now/")).toBe(r.back);
    expect((await leave("?sector=agriculture-dairy,education&robot=milking-robots")).back).toBe(page() + "?sector=agriculture-dairy,education"); // a robot needs exactly one sector
    expect((await leave("?sector=agriculture-dairy&robot=Milking")).back).toBe(page() + "?sector=agriculture-dairy");
    expect((await leave("?robot=milking-robots")).back).toBe(page());
  });
  it("only the two sign-in navigations are swapped for the recorder", () => {
    expect(SCRIPT.match(/location\.href = /g)).toHaveLength(2);
  });
  it("arriving from Contribute to this sector, signing in or up returns to the form with the same sector", async () => {
    expect(await leave("?sector=agriculture-dairy")).toEqual({ path: "/login", back: page() + "?sector=agriculture-dairy" });
    expect(await leave("?sector=agriculture-dairy,education", "#sign-up")).toEqual({ path: "/join", back: page() + "?sector=agriculture-dairy,education" });
    expect((await leave("?sector=agriculture-dairy&utm=x")).back).toBe(page() + "?sector=agriculture-dairy"); // only the sector is carried
  });
  it("a value the app would refuse is dropped, so the visitor still comes back to the page (not the home page)", async () => {
    const many = Array.from({ length: 21 }, (_, i) => "s" + i).join(",");
    for (const bad of ["a,a", "-x", "a--b", "x,", "a".repeat(61), many]) {
      expect(validateContributeReturn(page() + "?sector=" + bad, location.origin, "/contribute-now/"), bad).toBeNull();
      expect((await leave("?sector=" + bad)).back, bad).toBe(page());
    }
    for (const none of ["", "?sector=Education", "?other=education"]) expect((await leave(none)).back, none).toBe(page());
  });
  it("every address the form sends back is one the app accepts unchanged", async () => {
    for (const s of ["", "?sector=agriculture-dairy", "?sector=agriculture-dairy,education", "?sector=" + "a".repeat(60), "?sector=a,a"]) {
      const { back } = await leave(s);
      expect(validateContributeReturn(back, location.origin, "/contribute-now/"), s).toBe(back);
    }
  });
});

describe("Contribute to this sector (0.1.2, static; run on a local WordPress too)", () => {
  it("only on child pages of the Robots by Sector page, using the page slug as the sector", () => {
    expect(PHP).toContain("'robots-by-sector'");
    expect(PHP).toContain("RV_CONTRIBUTION_SECTOR_PARENT");
    expect(PHP).toMatch(/\$parent->post_name !== \$parent_slug/);
    expect(PHP).toContain("return sanitize_title( $page->post_name );");
  });
  it("shows only while the form is on and RV_CONTRIBUTE_PUBLIC is true, and never to WordPress administrators (0.1.4)", () => {
    expect(PHP).toContain("if ( ! rv_c2_enabled() || '' === rv_c2_sector_slug() ) {");
    expect(PHP).toContain("return defined( 'RV_CONTRIBUTE_PUBLIC' ) && true === RV_CONTRIBUTE_PUBLIC && ! rv_c2_is_wp_admin();");
    expect(PHP).not.toContain("|| current_user_can( 'manage_options' )");
  });
  it("links to the first form page with ?sector=, escaped, with the reference wording and plus icon, once per page", () => {
    expect(PHP).toContain("add_query_arg( 'sector', rv_c2_sector_slug(), home_url( '/' . ( $slugs ? $slugs[0] : 'contribute-now' ) . '/' ) )");
    expect(PHP).toContain("esc_url( $url )");
    expect(PHP).toContain("Contribute to this sector</a>");
    expect(PHP).toContain('<path d="M12 5v14M5 12h14"></path>');
    expect(PHP).toContain("false !== strpos( $content, 'rv-c2-sector-cta' )");
  });
  it("looks like the reference: outline button in #237A33, 44 px tall, radius 8, bold; with a hover and a visible focus ring", () => {
    expect(PHP).toContain("border:1.5px solid #237A33;border-radius:8px;color:#237A33");
    expect(PHP).toContain("min-height:44px");
    expect(PHP).toContain(".rv-c2-sector-btn:hover{");
    expect(PHP).toContain(".rv-c2-sector-btn:focus-visible{");
  });
  it("the form page ticks the sector from ?sector= (added in 0.1.1), only sectors that exist", () => {
    expect(SCRIPT).toContain("function preselectSectors()");
  });
});

describe("members contribute, administrators review (0.1.4)", () => {
  const sha = (t: string) => createHash("sha256").update(t).digest("hex");
  it("the member form's markup and styles are pinned (0.1.12: the robot answers are one .rv-rt block; 0.1.17: hidden while checking)", () => {
    const m = MARKUP.replace(/\r\n/g, "\n");
    expect(sha(m)).toBe("e2fa559c049e2b73c557ad77d58c2a5e64beb46840d727a7ef4bcba36826b149");
    expect(sha(m.replace('<div id="robot-choices" class="rv-rt"></div>', '<div id="robot-choices"></div>'))).toBe("687da231ecf8349eee7ba218b00b4e013c46925a55ff0576b6752f7f5bd49891");
    expect(sha(m.replace('<div class="rv-c2 rv-c2-checking" id="rv-c2">', '<div class="rv-c2" id="rv-c2">').replace('<div id="robot-choices" class="rv-rt"></div>', '<div id="robot-choices"></div>'))).toBe("27a473f40d24e3a1fe3474a028095286233ef3af99b0d8bf317f974e3c6c33c4"); // 0.1.17 changed only that class
    expect(sha(CSS.replace(/\r\n/g, "\n"))).toBe("06f56308c929af648e0b3509b16a8fa7dc4c76c006a255ff7cf4a4eba04cc985");
  });
  it("WordPress administrators get a note with a Moderation link instead of the form, and no form script (static; also run in PHP)", () => {
    expect(PHP).toContain("function rv_c2_is_wp_admin() {\n\treturn function_exists( 'current_user_can' ) && current_user_can( 'manage_options' );");
    expect(PHP).toContain("return rv_c2_is_wp_admin() ? rv_c2_admin_note() : rv_c2_markup( false );");
    expect(PHP).toContain("if ( rv_c2_is_target_page() && ! rv_c2_is_wp_admin() ) {\n\t\t\trv_c2_enqueue();");
    expect(PHP).toContain("if ( rv_c2_is_wp_admin() ) {\n\t\t\treturn rv_c2_admin_note();\n\t\t}\n\t\t$atts = shortcode_atts(");
    expect(PHP).toContain("esc_url( $app . '/moderation' )");
    expect(PHP).toContain("esc_html( 'You are signed in to WordPress as an administrator, so the Contribute form is hidden here");
  });
  it("0.1.17 signed in to the app as a reviewer: NOTHING of the form shows; the whole page is sent on to the app's /contribute (Moderation) with the link's context", async () => {
    window.history.replaceState(null, "", "/contribute-now/?sector=agriculture-dairy&field=milking-robots&return_to=" + encodeURIComponent("http://localhost:3000/robots-by-sector/agriculture-dairy/"));
    (window as any).__rvNav = undefined;
    try {
      await run(routes(undefined, { role: "admin", firstName: "Ola", stakeholder: null, reviewer: true }), BASE, REVIEWER_SLOW);
      const to = new URL((window as any).__rvNav);
      expect(to.origin + to.pathname).toBe(BASE + "/contribute");
      expect([to.searchParams.get("sector"), to.searchParams.get("field"), to.searchParams.get("return_to")]).toEqual(["agriculture-dairy", "milking-robots", "http://localhost:3000/robots-by-sector/agriculture-dairy/"]);
      expect(to.searchParams.get("form")).toBe("http://localhost:3000/contribute-now/");
      expect(q("#rv-c2").classList.contains("rv-c2-checking")).toBe(true); // still hidden: the browser is leaving
      expect(q("#member-area").hidden).toBe(true);
      expect(document.querySelector("#rv-c2-reviewer")).toBeNull();
      expect(calls.map((c) => c.path)).toEqual(["/api/auth/me"]); // no sectors, no My Contributions, no drafts
    } finally {
      window.history.replaceState(null, "", "/");
      await new Promise((r) => setTimeout(r, 450)); // let this test's fallback timer finish here
    }
  });
  it("0.1.17: while the browser is already leaving for Moderation (a slow answer), the fallback note never shows and the panel stays hidden", async () => {
    const LEAVING = REVIEWER.replace("window.__rvNav = to;", "window.__rvNav = to; window.dispatchEvent( new Event( 'beforeunload' ) );");
    await run(routes(undefined, { role: "admin", firstName: "Ola", stakeholder: null, reviewer: true }), BASE, LEAVING);
    await new Promise((r) => setTimeout(r, 60));
    expect(document.querySelector("#rv-c2-reviewer")).toBeNull();
    expect(q("#rv-c2").classList.contains("rv-c2-checking")).toBe(true);
    // marked as leaving: the stylesheet's 5-second safety reveal never comes (a slow answer from the app is not a failure)
    expect(q("#rv-c2").classList.contains("rv-c2-leaving")).toBe(true);
    expect(document.body.classList.contains("rv-c2-leaving")).toBe(true);
  });
  it("0.1.17: the rule that hides the page heading and the panel is in the page's <head> too (the theme paints its heading before the content)", () => {
    expect(PHP).toMatch(/add_action\(\s*'wp_head',\s*function \(\) \{\s*if \( rv_c2_is_target_page\(\) && ! rv_c2_is_wp_admin\(\) \) \{\s*echo RV_C2_CHECKING_CSS/);
    expect(PHP).toContain("const RV_C2_CHECKING_CSS = '<style id=\"rv-c2-checking-css\">body.rv-c2-checking .entry-header,body.rv-c2-checking .entry-title,.rv-c2.rv-c2-checking{visibility:hidden;");
    expect(PHP).toContain("body.rv-c2-leaving .entry-header,body.rv-c2-leaving .entry-title,.rv-c2.rv-c2-leaving{visibility:hidden!important;animation:none!important}");
  });
  it("signed in to the app as a reviewer, and the browser stays (last resort): the note with Go to Moderation and Sign Out; nothing else is asked", async () => {
    await run(routes(undefined, { role: "admin", firstName: "Ola", stakeholder: null, reviewer: true }), BASE, REVIEWER);
    await new Promise((r) => setTimeout(r, 60));
    expect(q("#member-area").hidden).toBe(true);
    expect(q("#guest").hidden).toBe(true);
    expect(q("#rv-c2").classList.contains("rv-c2-checking")).toBe(false);
    const note = q("#rv-c2-reviewer");
    expect(note.textContent).toContain("You are signed in to RoboValley as an administrator or moderator. Reviewers do not send contributions");
    expect(note.querySelector("a")!.getAttribute("href")).toBe(BASE + "/admin/moderation");
    expect(q("#rv-c2-go-moderation").getAttribute("href")).toBe(BASE + "/admin/moderation");
    expect(q("#rv-c2-go-moderation").textContent).toBe("Go to Moderation");
    expect(calls.map((c) => c.path)).toEqual(["/api/auth/me"]); // no sectors, no My Contributions, no drafts
    (note.querySelector("button") as HTMLButtonElement).click();
    await flush();
    expect(calls.at(-1)).toMatchObject({ path: "/api/auth/logout", method: "POST" });
    expect(document.querySelector("#rv-c2-reviewer")).toBeNull();
    expect(q("#guest").hidden).toBe(false);
  });
  it("a flagged moderator with a member profile is a reviewer too (the app says reviewer: true)", async () => {
    await run(routes(undefined, { role: "user", firstName: "Mo", stakeholder: "Teacher / lab in-charge", reviewer: true }), BASE, REVIEWER);
    expect(q("#member-area").hidden).toBe(true);
    expect((window as any).__rvNav).toMatch(/\/contribute\?/);
    await new Promise((r) => setTimeout(r, 60));
    expect(q("#rv-c2-reviewer")).not.toBeNull();
  });
  it("a member (reviewer: false) sees exactly the 0.1.3 form", async () => {
    await run(routes(undefined, { role: "user", firstName: "Asha", stakeholder: "Teacher / lab in-charge", reviewer: false }));
    expect(q("#member-area").hidden).toBe(false);
    expect(document.querySelector("#rv-c2-reviewer")).toBeNull();
    expect(q("#member-name").textContent).toBe("Asha");
    expect(q("#history").textContent).toContain("Waiting one · Agriculture & Dairy · Pending review");
    expect(document.querySelectorAll("#history .hint").length).toBe(1); // only the rejected item's reason, as before
  });
  it("My Contributions shows every reply under its item, whatever the status, and the app's 'Replied' label", async () => {
    const withReplies = { ...MINE, items: [
      { id: 7, title: "Waiting one", status: "pending_review", statusLabel: "Replied", sectors: [], note: null, replies: [{ message: "Thanks, could you add a photo?", at: "2026-11-11T10:00:00.000Z" }] },
      { id: 8, title: "Live one", status: "published", statusLabel: "Published", sectors: [], note: null, replies: [{ message: "First reply", at: "2026-11-10T10:00:00.000Z" }, { message: "Second reply <b>not bold</b>", at: "2026-11-11T09:00:00.000Z" }] },
      { id: 9, title: "Not this time", status: "rejected", statusLabel: "Not accepted", sectors: [], note: "This reads as an advert.", replies: [] },
    ] };
    await run(routes((c) => (c.path === "/api/contributions/mine" ? reply(withReplies) : undefined)));
    const rows = Array.from(document.querySelectorAll("#history li"));
    expect(rows[0]!.textContent).toContain("Waiting one · Replied");
    expect(rows[0]!.textContent).toContain("Reply from RoboValley: Thanks, could you add a photo?");
    expect(Array.from(rows[1]!.querySelectorAll(".hint")).map((h) => h.textContent)).toEqual(["Reply from RoboValley: First reply", "Reply from RoboValley: Second reply <b>not bold</b>"]);
    expect(rows[1]!.querySelector("b")).toBeNull(); // text, never HTML
    expect(Array.from(rows[2]!.querySelectorAll(".hint")).map((h) => h.textContent)).toEqual(["This reads as an advert."]);
  });
  it("if the app refuses a reviewer's submission (403), the form shows the app's message", async () => {
    const msg = "Administrators and moderators review contributions. Please use a member account to contribute.";
    await run(routes((c) => (c.path === "/api/contributions" && c.method === "POST" ? reply({ success: false, error: "REVIEWER_CANNOT_CONTRIBUTE", message: msg }, 403) : undefined)));
    fillValid();
    await submit();
    expect(q("#message").textContent).toContain(msg);
  });
});

describe("structured categories and Edit after changes are requested (0.1.5)", () => {
  const SAVED = { success: true, contribution: {
    id: 55, status: "changes_requested", type: "improve", typeChosen: true, title: "Solar milking robot", description: "A student team built a small solar milking unit.",
    directory: [
      { category: "Projects", remarks: "Tested for six weeks.", links: [{ type: "Website", url: "https://example.org/milker", gist: "The build log" }] },
      { category: "Events", remarks: "", links: [] },
    ],
    sectors: ["education"], photos: [{ id: 901, position: 1, alt: "The milking unit", mime: "image/png" }],
    contact: { name: "Asha", email: "asha@example.com", phone: null, shareWithModerators: true, source: "form" }, // typed into an older form: kept, not shown
    shareContact: true,
  } };
  const WITH_CHANGES = { ...MINE, items: [...MINE.items, { id: 55, title: "Solar milking robot", status: "changes_requested", statusLabel: "Changes requested", sectors: [], note: "Please add the district.", replies: [] }] };
  const editRoutes = (extra: (c: Call) => Response | undefined = () => undefined) => routes((c) => extra(c) ?? (c.path === "/api/contributions/mine" ? reply(WITH_CHANGES) : c.path === "/api/contributions/55" && c.method === "GET" ? reply(SAVED) : undefined));
  const openEdit = async () => {
    await run(editRoutes((c) => (c.method === "PATCH" ? reply({ success: true, id: 55, status: "changes_requested" }) : c.path.startsWith("/api/contributions/55/photos") && c.method === "DELETE" ? reply({ success: true }) : c.path === "/api/contributions/55/contact" ? reply({ success: true }) : c.path === "/api/contributions/55/submit" ? reply({ success: true, id: 55, status: "pending_review" }) : undefined)));
    const edit = Array.from(document.querySelectorAll<HTMLButtonElement>("#history button.rv-c2-edit"));
    expect(edit).toHaveLength(1);
    edit[0]!.click();
    await flush();
  };

  it("the payload carries the categories, remarks and links as structured data, and the folded text as before", async () => {
    await run(routes((c) => (c.path === "/api/contributions" && c.method === "POST" ? reply({ success: true, id: 41, status: "draft" }, 201) : c.path.endsWith("/submit") ? reply({ success: true, id: 41, status: "pending_review" }) : undefined)));
    fillValid();
    addLink("Website", "https://example.org/club", "Our club page");
    (document.querySelector(".category-details:not([hidden]) [name=remarks]") as HTMLTextAreaElement).value = "  Open   on Saturdays ";
    await submit();
    const create = calls.find((c) => c.path === "/api/contributions" && c.method === "POST")!;
    expect(create.body.directory).toEqual([{ category: "Projects", remarks: "Open on Saturdays", links: [{ type: "Website", url: "https://example.org/club", gist: "Our club page" }] }]);
    expect(create.body.description).toContain("Directory categories: Projects");
    expect(create.body.description).toContain("[Projects] Link 1 (Website): https://example.org/club - Our club page");
    expect(create.body.fromSectorPage).toBe(false); // the general Contribute page
  });
  it("Edit appears only for an item with Changes requested", async () => {
    await run(editRoutes());
    const rows = Array.from(document.querySelectorAll("#history li"));
    expect(rows.map((r) => !!r.querySelector("button.rv-c2-edit"))).toEqual([false, false, false, true]);
    expect(rows[3]!.querySelector("button")!.getAttribute("aria-label")).toBe("Edit: Solar milking robot");
  });
  it("Edit fills the same form: title, your words, categories with remarks and links, sectors (in the list), the saved photo and the contact box", async () => {
    await openEdit();
    expect(calls.some((c) => c.path === "/api/contributions/55" && c.method === "GET")).toBe(true);
    expect(field("title").value).toBe("Solar milking robot");
    expect(field("description").value).toBe("A student team built a small solar milking unit.");
    const checked = Array.from(document.querySelectorAll<HTMLInputElement>("#choices input")).filter((i) => i.checked).map((i) => i.value);
    expect(checked).toEqual(["Projects", "Events"]);
    const open = Array.from(document.querySelectorAll<HTMLFieldSetElement>(".category-details")).filter((p) => !p.hidden);
    expect(open.map((p) => p.querySelector("legend")!.textContent)).toEqual(["Projects", "Events"]);
    expect((open[0]!.querySelector("[name=remarks]") as HTMLTextAreaElement).value).toBe("Tested for six weeks.");
    const row = open[0]!.querySelector(".references")!.firstElementChild!;
    expect((row.querySelector("select") as HTMLSelectElement).value).toBe("Website");
    expect((row.querySelector("[name=referenceUrl]") as HTMLInputElement).value).toBe("https://example.org/milker");
    expect((row.querySelector("[name=referenceGist]") as HTMLInputElement).value).toBe("The build log");
    expect(Array.from(document.querySelectorAll<HTMLInputElement>("#sector-choices input")).filter((i) => i.checked).map((i) => i.value)).toEqual(["education"]);
    const photo = q("#photos").lastElementChild!;
    expect(photo.querySelector("legend")!.textContent).toBe("Photo 1 · already saved");
    expect((photo.querySelector("input") as HTMLInputElement).value).toBe("The milking unit");
    expect((photo.querySelector("input") as HTMLInputElement).readOnly).toBe(true);
    expect(q("#photo-count").textContent).toBe("1 of 3 photos");
    expect(field("shareContact").checked).toBe(true);
    expect(q("#sector-picker").hidden).toBe(false); expect(q("#sector-fixed").hidden).toBe(true);
    expect(q("#sector-chips").textContent).toBe("Education×");
    expect(q("#rv-c2-editing").textContent).toContain("Editing “Solar milking robot”: make the changes the moderator asked for");
  });
  it("Submit for Review saves the change (PATCH with the structured data), removes a photo you took out, and sends it again", async () => {
    await openEdit();
    (q("#photos").lastElementChild!.querySelector(".remove") as HTMLButtonElement).click();
    field("title").value = "Solar milking robot, Guntur";
    await submit();
    const patch = calls.find((c) => c.method === "PATCH")!;
    expect(patch.path).toBe("/api/contributions/55");
    expect(patch.body.title).toBe("Solar milking robot, Guntur");
    expect(patch.body.sectors).toEqual(["education"]);
    expect(patch.body.directory.map((d: any) => d.category)).toEqual(["Projects", "Events"]);
    expect(patch.body.description.startsWith("A student team built a small solar milking unit.\n\nDirectory categories: Projects, Events")).toBe(true);
    const after = calls.slice(calls.indexOf(patch) + 1).map((c) => `${c.method} ${c.path}`);
    expect(after).toEqual(["DELETE /api/contributions/55/photos?photoId=901", "POST /api/contributions/55/submit", "GET /api/contributions/mine"]);
    expect(patch.body.shareContact).toBe(true);
    expect(calls.some((c) => c.method === "POST" && c.path === "/api/contributions")).toBe(false); // no new contribution
    expect(document.querySelector("#rv-c2-editing")).toBeNull();
    expect(q("#message").textContent).toContain("sent for review");
  });
  it("Edit of an item started on the general page shows the list, even when Edit is opened on a sector page; Cancel goes back to the page's sector (0.1.19: a chip in the list)", async () => {
    history.replaceState(null, "", "/contribute-now/?sector=agriculture-dairy");
    try {
      await openEdit(); // SAVED has no fromSectorPage: started on the general page (or before 0.1.9)
      expect(q("#sector-picker").hidden).toBe(false); expect(q("#sector-fixed").hidden).toBe(true);
      expect(Array.from(document.querySelectorAll<HTMLInputElement>("#sector-choices input")).filter((i) => i.checked).map((i) => i.value)).toEqual(["education"]);
      (Array.from(document.querySelectorAll<HTMLButtonElement>("#rv-c2-editing button")).find((b) => b.textContent === "Cancel editing"))!.click();
      expect(q("#sector-fixed").hidden).toBe(true); expect(q("#sector-picker").hidden).toBe(false);
      expect(Array.from(document.querySelectorAll<HTMLInputElement>("#sector-choices input")).filter((i) => i.checked).map((i) => i.value)).toEqual(["agriculture-dairy"]);
    } finally { history.replaceState(null, "", "/"); }
  });
  const openEditOf = async (contribution: Record<string, unknown>) => {
    const saved = { success: true, contribution: { ...SAVED.contribution, ...contribution } };
    await run(routes((c) => (c.path === "/api/contributions/mine" ? reply(WITH_CHANGES) : c.path === "/api/contributions/55" && c.method === "GET" ? reply(saved) : c.method === "PATCH" ? reply({ success: true, id: 55, status: "changes_requested" }) : c.path.startsWith("/api/contributions/55/photos") && c.method === "DELETE" ? reply({ success: true }) : c.path === "/api/contributions/55/submit" ? reply({ success: true, id: 55, status: "pending_review" }) : undefined)));
    (document.querySelector("#history button.rv-c2-edit") as HTMLButtonElement).click();
    await flush();
  };
  // 0.1.19 (the owner's decision of 01-12-2026): Edit shows the normal list for every contribution, with the same rules as a new one
  // (at least one, up to 20, searchable). Where the item was started is still recorded by the app and is never sent again on Edit.
  it("a member asked by a moderator to fix the sector can change it in Edit: an item started on a sector page opens with the list, its saved sector as a chip; the member removes it, chooses another and sends it", async () => {
    await openEditOf({ fromSectorPage: true });
    expect(q("#sector-picker").hidden).toBe(false); expect(q("#sector-fixed").hidden).toBe(true);
    expect(q("#sector-chips").textContent).toBe("Education×");
    (q("#sector-chips .chip button") as HTMLButtonElement).click(); // removes Education
    expect(q("#sector-toggle").textContent).toBe("Choose sectors");
    await submit(); // at least one sector, as for a new contribution
    expect(q<HTMLInputElement>("#sector-search").validationMessage).toBe("Choose at least one sector.");
    expect(q("#sector-panel").hidden).toBe(false);
    expect(calls.some((c) => c.method === "PATCH")).toBe(false);
    const agri = q<HTMLInputElement>('#sector-choices input[value="agriculture-dairy"]');
    agri.checked = true; agri.dispatchEvent(new Event("change"));
    expect(q("#sector-chips").textContent).toBe("Agriculture & Dairy×");
    expect(q<HTMLInputElement>("#sector-search").validationMessage).toBe("");
    await submit();
    const patch = calls.find((c) => c.method === "PATCH")!;
    expect(patch.path).toBe("/api/contributions/55");
    expect(patch.body.sectors).toEqual(["agriculture-dairy"]);
    expect(patch.body.fromSectorPage).toBe(false); // only a new contribution says where it was started; the app keeps it (sector-page-origin.test.ts)
    expect(q("#message").textContent).toContain("sent for review");
    expect(q("#sector-picker").hidden).toBe(false); // after sending, the general page shows its list again
  });
  it("Edit's list has the same rules as a new contribution: searchable, and at most 20 (after the 20th the rest cannot be ticked)", async () => {
    const MANY = { success: true, sectors: Array.from({ length: 22 }, (_, i) => ({ slug: `sector-${i + 1}`, name: `Sector ${i + 1}` })) };
    const saved = { success: true, contribution: { ...SAVED.contribution, fromSectorPage: true, sectors: Array.from({ length: 20 }, (_, i) => `sector-${i + 1}`) } };
    await run(routes((c) => (c.path === "/api/contributions/sectors" ? reply(MANY) : c.path === "/api/contributions/mine" ? reply(WITH_CHANGES) : c.path === "/api/contributions/55" && c.method === "GET" ? reply(saved) : undefined)));
    (document.querySelector("#history button.rv-c2-edit") as HTMLButtonElement).click();
    await flush();
    const box = (slug: string) => q<HTMLInputElement>(`#sector-choices input[value="${slug}"]`);
    expect(q("#sector-picker").hidden).toBe(false); expect(q("#sector-toggle").textContent).toBe("20 sectors chosen");
    expect(box("sector-21").disabled).toBe(true); expect(box("sector-1").disabled).toBe(false);
    (document.querySelector("#sector-chips .chip button") as HTMLButtonElement).click(); // one removed: the others can be ticked again
    expect(box("sector-21").disabled).toBe(false);
    q<HTMLButtonElement>("#sector-toggle").click();
    const search = q<HTMLInputElement>("#sector-search");
    search.value = "sector 22"; search.dispatchEvent(new Event("input"));
    expect(Array.from(document.querySelectorAll<HTMLLabelElement>("#sector-choices label")).filter((l) => !l.hidden).map((l) => l.textContent)).toEqual(["Sector 22"]);
  });
  it("Edit opened on another sector's page: the item's own saved sector as a chip in the list, not the page's; Cancel goes back to the page's (a chip)", async () => {
    history.replaceState(null, "", "/contribute-now/?sector=agriculture-dairy");
    try {
      await openEditOf({ fromSectorPage: true });
      expect(q("#sector-fixed").hidden).toBe(true); expect(q("#sector-picker").hidden).toBe(false);
      expect(Array.from(document.querySelectorAll<HTMLInputElement>("#sector-choices input")).filter((i) => i.checked).map((i) => i.value)).toEqual(["education"]);
      (Array.from(document.querySelectorAll<HTMLButtonElement>("#rv-c2-editing button")).find((b) => b.textContent === "Cancel editing"))!.click();
      expect(q("#sector-fixed").hidden).toBe(true); expect(q("#sector-picker").hidden).toBe(false);
      expect(Array.from(document.querySelectorAll<HTMLInputElement>("#sector-choices input")).filter((i) => i.checked).map((i) => i.value)).toEqual(["agriculture-dairy"]);
    } finally { history.replaceState(null, "", "/"); }
  });
  it("a saved sector that is no longer offered is not ticked: the list opens with nothing chosen, so the member chooses again", async () => {
    await openEditOf({ fromSectorPage: true, sectors: ["retired-sector"] });
    expect(q("#sector-fixed").hidden).toBe(true); expect(q("#sector-picker").hidden).toBe(false);
    expect(Array.from(document.querySelectorAll<HTMLInputElement>("#sector-choices input")).some((i) => i.checked)).toBe(false);
  });
  it("every origin (started on a sector page, on the general page, never recorded, or not exactly true): Edit shows the list with the saved sectors ticked, on the general page and on that same sector's page", async () => {
    const listWithSaved = () => {
      expect(q("#sector-picker").hidden).toBe(false); expect(q("#sector-fixed").hidden).toBe(true);
      expect(Array.from(document.querySelectorAll<HTMLInputElement>("#sector-choices input")).filter((i) => i.checked).map((i) => i.value)).toEqual(["education"]);
    };
    // the app before 022 answers fromSectorPage: false; an app without that change sends no fromSectorPage at all
    for (const fromSectorPage of [true, "true", false, undefined]) {
      await openEditOf({ fromSectorPage }); listWithSaved();
    }
    history.replaceState(null, "", "/contribute-now/?sector=education");
    try {
      for (const fromSectorPage of [true, false, undefined]) {
        await openEditOf({ fromSectorPage }); listWithSaved();
      }
    } finally { history.replaceState(null, "", "/"); }
  });
  it("Cancel editing empties the form and leaves Edit; an item that is no longer waiting for changes is not opened", async () => {
    await openEdit();
    (q("#rv-c2-editing").querySelector("button") as HTMLButtonElement).click();
    expect(document.querySelector("#rv-c2-editing")).toBeNull();
    expect(field("title").value).toBe("");
    expect(Array.from(document.querySelectorAll<HTMLInputElement>("#choices input")).some((i) => i.checked)).toBe(false);
    expect(q("#photos").querySelectorAll("fieldset").length).toBe(0);
    await run(routes((c) => (c.path === "/api/contributions/mine" ? reply(WITH_CHANGES) : c.path === "/api/contributions/55" ? reply({ success: true, contribution: { ...SAVED.contribution, status: "pending_review" } }) : undefined)));
    (document.querySelector("#history button.rv-c2-edit") as HTMLButtonElement).click();
    await flush();
    expect(document.querySelector("#rv-c2-editing")).toBeNull();
    expect(q("#message").textContent).toBe("This contribution cannot be edited right now.");
  });

  // P1 (0.1.10): Edit keeps the saved type and lets the member change it
  const ticked = () => Array.from(document.querySelectorAll<HTMLInputElement>('#type-choices input[name="type"]')).filter((i) => i.checked).map((i) => i.value);
  it("Edit ticks the type the member chose (typeChosen: true), for each of the three; nothing else is ticked and there is no older-form note", async () => {
    for (const type of ["problem", "improve", "resource"]) {
      await openEditOf({ type, typeChosen: true });
      expect(ticked()).toEqual([type]);
      expect(q("#type-older").hidden).toBe(true);
    }
  });
  it("keeping the saved type: Submit for Review sends it again with typeChosen", async () => {
    await openEditOf({ type: "improve", typeChosen: true });
    await submit();
    const patch = calls.find((c) => c.method === "PATCH")!;
    expect(patch.body).toMatchObject({ type: "improve", typeChosen: true });
    expect(q("#message").textContent).toContain("sent for review");
  });
  it("changing it: the member picks another type and the change is what is sent", async () => {
    await openEditOf({ type: "improve", typeChosen: true });
    chooseType("resource");
    expect(ticked()).toEqual(["resource"]); // radio buttons: one at a time
    await submit();
    expect(calls.find((c) => c.method === "PATCH")!.body).toMatchObject({ type: "resource", typeChosen: true });
  });
  it("an older contribution (sent before the form asked: typeChosen false or missing) opens with nothing ticked and a short note; it cannot be sent until a type is chosen", async () => {
    for (const older of [{ type: "resource", typeChosen: false }, { type: "resource", typeChosen: undefined }, { type: "resource", typeChosen: "true" }]) {
      await openEditOf(older);
      expect(ticked()).toEqual([]); // the stored 'resource' was a default, not a choice: it is not shown as one
      expect(q("#type-older").hidden).toBe(false);
      expect(q("#type-older").textContent).toBe("This contribution was sent before the form asked this. Choose one.");
      await submit();
      expect(typeBox("problem").validationMessage).toBe("Choose what you would like to share.");
      expect(calls.filter((c) => c.method === "PATCH")).toEqual([]);
    }
    chooseType("problem");
    await submit();
    expect(calls.find((c) => c.method === "PATCH")!.body).toMatchObject({ type: "problem", typeChosen: true });
    expect(q("#type-older").hidden).toBe(true); // the form is empty again after sending
  });
  it("Cancel editing clears the type and the older-form note", async () => {
    await openEditOf({ type: "resource", typeChosen: false });
    chooseType("improve");
    (Array.from(document.querySelectorAll<HTMLButtonElement>("#rv-c2-editing button")).find((b) => b.textContent === "Cancel editing"))!.click();
    expect(ticked()).toEqual([]); expect(q("#type-older").hidden).toBe(true);
  });
});

describe("pick a type (0.1.10, P1)", () => {
  it("the form starts with 'What would you like to share?': three required choices, in this order, nothing ticked", async () => {
    await run(routes());
    const field0 = q("#contribute").querySelector("fieldset")!;
    expect(field0.id).toBe("type-field"); // the first question in the form
    expect(field0.querySelector("legend")!.textContent).toBe("What would you like to share? *");
    const boxes = Array.from(field0.querySelectorAll<HTMLInputElement>('input[name="type"]'));
    expect(boxes.map((b) => [b.type, b.value, b.parentElement!.textContent, b.required])).toEqual([
      ["radio", "problem", "Describe a problem", true], ["radio", "improve", "Share an idea", true], ["radio", "resource", "Share a video or resource", true]]);
    expect(boxes.some((b) => b.checked)).toBe(false);
    expect(q("#type-older").hidden).toBe(true);
  });
  it("each choice is sent as its stored value with typeChosen: true (problem / improve / resource)", async () => {
    for (const type of ["problem", "improve", "resource"]) {
      await run(routes((c) => (c.path === "/api/contributions" && c.method === "POST" ? reply({ success: true, id: 41, status: "draft" }, 201) : c.path.endsWith("/submit") ? reply({ success: true, id: 41, status: "pending_review" }) : undefined)));
      fillValid(type);
      await submit();
      const create = calls.find((c) => c.path === "/api/contributions" && c.method === "POST")!;
      expect(create.body.type).toBe(type);
      expect(create.body.typeChosen).toBe(true);
      expect(q("#message").textContent).toContain("sent for review");
      expect(Array.from(document.querySelectorAll<HTMLInputElement>('#type-choices input')).some((b) => b.checked)).toBe(false); // ready for the next one
    }
  });
  it("on a sector page the type question is the same and is sent the same way", async () => {
    history.replaceState(null, "", "/contribute-now/?sector=education");
    try {
      await run(routes((c) => (c.path === "/api/contributions" && c.method === "POST" ? reply({ success: true, id: 43, status: "draft" }, 201) : c.path.endsWith("/submit") ? reply({ success: true, id: 43, status: "pending_review" }) : undefined)));
      expect(q("#type-field").hidden).toBe(false);
      fillValid("improve");
      await submit();
      expect(calls.find((c) => c.path === "/api/contributions" && c.method === "POST")!.body).toMatchObject({ type: "improve", typeChosen: true, sectors: ["education"], fromSectorPage: true });
    } finally { history.replaceState(null, "", "/"); }
  });
  it("if the app refuses the type, its message is shown on the type question", async () => {
    await run(routes((c) => (c.path === "/api/contributions" && c.method === "POST" ? reply({ success: false, error: "VALIDATION_FAILED", message: "Please fix the highlighted fields.", fieldErrors: { type: "Choose what you would like to share: a problem, an idea, or a video or resource." } }, 400) : undefined)));
    fillValid("problem");
    await submit();
    expect(typeBox("problem").validationMessage).toBe("Choose what you would like to share: a problem, an idea, or a video or resource.");
    expect(q("#message").textContent).toContain("Please fix the highlighted fields.");
  });
  it("the script no longer sends a fixed 'resource': the type comes only from the member's choice", () => {
    expect(SCRIPT).not.toMatch(/var TYPE = 'resource'/);
    expect(SCRIPT).toContain("type: chosenType(), typeChosen: true");
  });
});

describe("no Sign Out on the Contribute page (0.1.6)", () => {
  const BUTTON = /const RV_C2_SIGN_OUT_BUTTON = '([^']+)';/.exec(PHP)![1];
  // What the Contribute page serves: the same two replacements rv_c2_markup( false ) makes in PHP (also run in real PHP, see the PR)
  const CONTRIBUTE_PAGE = MARKUP.replace(BUTTON, "").replace('<div class="rv-c2 rv-c2-checking" id="rv-c2">', '<div class="rv-c2 rv-c2-checking" id="rv-c2" data-sign-out="no">');
  const ACCOUNT_JS = readFileSync(join(__dirname, "..", "frontend", "wordpress", "plugins", "robovalley-landing", "assets", "robovalley-account.js"), "utf8");

  it("the PHP removes exactly the banner's button from the markup (it is in the file once), on the server, not with CSS", () => {
    expect(BUTTON).toBe(' <button type="button" id="sign-out">Sign Out</button>');
    expect(MARKUP.split(BUTTON).length).toBe(2); // exactly once, so a change to the HTML cannot silently leave it in
    expect(MARKUP).toContain('<div class="rv-c2 rv-c2-checking" id="rv-c2">'); // 0.1.17: hidden until the form knows who is signed in
    expect(CONTRIBUTE_PAGE).not.toContain('id="sign-out"'); expect(CONTRIBUTE_PAGE).not.toContain("Sign Out");
    expect(CONTRIBUTE_PAGE).toContain('<strong id="member-name"></strong> · Registered member</p>'); // the banner text stays
    expect(PHP).toContain("$html = str_replace( RV_C2_SIGN_OUT_BUTTON, '', $html );");
    expect(CSS).not.toMatch(/sign-out/); // not hidden with CSS
  });
  it("only the Contribute page drops it: the switched form pages pass false; the shortcode keeps it unless sign_out=\"no\"", () => {
    expect(PHP).toContain("rv_c2_markup( false ); // the Contribute page: no Sign Out in the banner");
    expect(PHP).toContain("shortcode_atts( array( 'sign_out' => 'yes' )");
    expect(PHP).toContain("return rv_c2_markup( 'no' !== strtolower( trim( (string) $atts['sign_out'] ) ) );");
    expect(PHP).toContain("function rv_c2_markup( $sign_out = true ) {"); // anything else gets the button, as before
  });
  it("a member on the Contribute page: the banner shows the name and 'Registered member', no Sign Out in the page; the form works as before", async () => {
    await run(routes(), BASE, SCRIPT, CONTRIBUTE_PAGE);
    expect(q("#member-area").hidden).toBe(false);
    expect(q("#member-name").textContent).toBe("Asha");
    expect(q("#member-name").parentElement!.textContent).toBe("Asha · Registered member");
    expect(document.querySelector("#sign-out")).toBeNull();
    expect(document.body.textContent).not.toContain("Sign Out");
    expect(q("#sector-choices").querySelectorAll("input").length).toBe(2); // sectors still load
    expect(q("#history").textContent).toContain("Waiting one");
  });
  it("a reviewer on the Contribute page is sent on to Moderation; if the browser stays, the note and the Moderation link, without a Sign Out button", async () => {
    await run(routes(undefined, { role: "admin", firstName: "Ola", stakeholder: null, reviewer: true }), BASE, REVIEWER, CONTRIBUTE_PAGE);
    expect((window as any).__rvNav).toMatch(/^https:\/\/app\.example\.test\/contribute\?/);
    await new Promise((r) => setTimeout(r, 60));
    const note = q("#rv-c2-reviewer");
    expect(note.querySelector("a")!.getAttribute("href")).toBe(BASE + "/admin/moderation");
    expect(note.querySelector("button")).toBeNull();
    expect(document.body.textContent).not.toContain("Sign Out");
  });
  it("anywhere else the form keeps its Sign Out, and the site header's account menu has Sign out for every signed-in user", async () => {
    await run(routes());
    expect(q("#sign-out").textContent).toBe("Sign Out");
    expect(ACCOUNT_JS).toContain("b.textContent = 'Sign out';");
    expect(ACCOUNT_JS).toMatch(/any other signed-in user[^\n]*then "Sign out"/);
    expect(ACCOUNT_JS).not.toMatch(/contribute/i); // the header does not treat the Contribute page differently
  });
});

describe("sectors: a searchable list, and the sector chosen from a sector page (0.1.7; 0.1.19: a chip, more can be added)", () => {
  const SIX = { success: true, sectors: [["agriculture-dairy", "Agriculture & Dairy"], ["education", "Education"], ["healthcare", "Healthcare"], ["manufacturing", "Manufacturing"], ["logistics", "Logistics"], ["energy", "Energy"]].map(([slug, name]) => ({ slug, name })) };
  const many = (n: number) => ({ success: true, sectors: Array.from({ length: n }, (_, i) => ({ slug: `sector-${i + 1}`, name: `Sector ${i + 1}` })) });
  const at = async (search: string, sectors: unknown = SIX, extra: (c: Call) => Response | undefined = () => undefined, status = 200) => {
    history.replaceState(null, "", "/contribute-now/" + search);
    await run(routes((c) => extra(c) ?? (c.path === "/api/contributions/sectors" ? reply(sectors, status) : undefined)));
  };
  afterEach(() => history.replaceState(null, "", "/"));
  const box = (slug: string) => q<HTMLInputElement>(`#sector-choices input[value="${slug}"]`);
  const tick = (slug: string) => { box(slug).checked = true; box(slug).dispatchEvent(new Event("change")); };
  const visible = () => Array.from(document.querySelectorAll<HTMLLabelElement>("#sector-choices label")).filter((l) => !l.hidden).map((l) => l.textContent);

  it("opened directly: the list (a button that opens it), nothing chosen, no fixed line", async () => {
    await at("");
    expect(q("#sector-fixed").hidden).toBe(true); expect(q("#sector-picker").hidden).toBe(false);
    const toggle = q<HTMLButtonElement>("#sector-toggle");
    expect(toggle.textContent).toBe("Choose sectors"); expect(toggle.disabled).toBe(false); expect(toggle.getAttribute("aria-expanded")).toBe("false");
    expect(q("#sector-panel").hidden).toBe(true);
    toggle.click();
    expect(q("#sector-panel").hidden).toBe(false); expect(toggle.getAttribute("aria-expanded")).toBe("true");
    expect(document.activeElement).toBe(q("#sector-search"));
    expect(visible().length).toBe(6);
  });
  it("typing filters the list; no match says so; Enter in the search box never sends the form; Escape closes the list", async () => {
    await at("");
    q<HTMLButtonElement>("#sector-toggle").click();
    const search = q<HTMLInputElement>("#sector-search");
    search.value = "edu"; search.dispatchEvent(new Event("input"));
    expect(visible()).toEqual(["Education"]);
    search.value = "zzz"; search.dispatchEvent(new Event("input"));
    expect(visible()).toEqual([]); expect(q("#sector-none").hidden).toBe(false);
    const enter = new KeyboardEvent("keydown", { key: "Enter", cancelable: true }); search.dispatchEvent(enter);
    expect(enter.defaultPrevented).toBe(true);
    search.dispatchEvent(new KeyboardEvent("keydown", { key: "Escape" }));
    expect(q("#sector-panel").hidden).toBe(true); expect(document.activeElement).toBe(q("#sector-toggle"));
  });
  it("chosen sectors show as chips that can be removed; the button counts them", async () => {
    await at("");
    tick("education"); tick("energy");
    expect(q("#sector-toggle").textContent).toBe("2 sectors chosen");
    const chips = Array.from(document.querySelectorAll("#sector-chips .chip"));
    expect(chips.map((c) => c.firstChild!.textContent)).toEqual(["Education", "Energy"]);
    expect(chips[0]!.querySelector("button")!.getAttribute("aria-label")).toBe("Remove Education");
    (chips[0]!.querySelector("button") as HTMLButtonElement).click();
    expect(box("education").checked).toBe(false); expect(q("#sector-toggle").textContent).toBe("1 sector chosen");
  });
  it("at most 20: after the 20th the other sectors cannot be ticked; at least 1 is still required", async () => {
    await at("", many(22));
    for (let i = 1; i <= 20; i++) tick(`sector-${i}`);
    expect(box("sector-21").disabled).toBe(true); expect(box("sector-1").disabled).toBe(false);
    (document.querySelector("#sector-chips .chip button") as HTMLButtonElement).click();
    expect(box("sector-21").disabled).toBe(false);
  });
  const chipNames = () => Array.from(document.querySelectorAll("#sector-chips .chip")).map((c) => c.firstChild!.textContent);
  it("from a sector page (?sector=agriculture-dairy): only that sector is chosen, as a chip in the normal list (0.1.19; no fixed line, no Change link)", async () => {
    await at("?sector=agriculture-dairy");
    expect(q("#sector-fixed").hidden).toBe(true); expect(q("#sector-picker").hidden).toBe(false);
    expect(chipNames()).toEqual(["Agriculture & Dairy"]);
    expect(q("#sector-toggle").textContent).toBe("1 sector chosen");
    expect(box("agriculture-dairy").checked).toBe(true);
    expect(Array.from(document.querySelectorAll<HTMLInputElement>("#sector-choices input")).filter((i) => i.checked).map((i) => i.value)).toEqual(["agriculture-dairy"]);
    expect(document.querySelector("#sector-change")).toBeNull();
    expect(MARKUP).not.toContain("sector-change"); expect(SCRIPT).not.toContain("sector-change");
  });
  it("on a sector page other sectors can be added (0.1.19); a problem found on Send keeps them all", async () => {
    await at("?sector=agriculture-dairy");
    tick("education");
    expect(chipNames()).toEqual(["Agriculture & Dairy", "Education"]);
    await submit(); // invalid form (no title): nothing is cleared
    expect(q("#sector-fixed").hidden).toBe(true); expect(q("#sector-picker").hidden).toBe(false);
    expect(Array.from(document.querySelectorAll<HTMLInputElement>("#sector-choices input")).filter((i) => i.checked).map((i) => i.value)).toEqual(["agriculture-dairy", "education"]);
  });
  it("if the app refuses the preset sector, the message says so; the list stays as it was, the sector still chosen (0.1.19)", async () => {
    await at("?sector=agriculture-dairy", SIX, (c) => c.method === "POST" && c.path === "/api/contributions" ? reply({ success: false, error: "VALIDATION_FAILED", message: "Check the highlighted fields.", fieldErrors: { sectors: "Choose sectors from the list." } }, 400) : undefined);
    chooseType("problem");
    field("title").value = "Weekend robotics club"; field("description").value = "A free weekend club where students build simple robots.";
    const p = q<HTMLInputElement>('#choices input[value="Projects"]'); p.checked = true; p.dispatchEvent(new Event("change"));
    await submit();
    expect(q("#message").textContent).toContain("Check the highlighted fields.");
    expect(q("#sector-picker").hidden).toBe(false); expect(q("#sector-fixed").hidden).toBe(true);
    expect(box("agriculture-dairy").checked).toBe(true);
  });
  it("a hand-made link with several sectors chooses them all, as chips in the list (0.1.19)", async () => {
    await at("?sector=agriculture-dairy,education");
    expect(chipNames()).toEqual(["Agriculture & Dairy", "Education"]);
    expect(q("#sector-picker").hidden).toBe(false); expect(q("#sector-fixed").hidden).toBe(true);
  });
  it("a slug that is not a sector (archived, switched off, unknown) falls back to the normal list with nothing chosen, and says so (0.1.16)", async () => {
    await at("?sector=not-a-sector");
    expect(q("#sector-fixed").hidden).toBe(true); expect(q("#sector-picker").hidden).toBe(false);
    expect(Array.from(document.querySelectorAll<HTMLInputElement>("#sector-choices input")).some((i) => i.checked)).toBe(false);
    const note = q("#sector-gone");
    expect(note.hidden).toBe(false); expect(note.getAttribute("role")).toBe("status"); expect(note.className).toBe("notice");
    expect(note.textContent).toBe("The sector in the link you followed is not open for contributions right now, so none is chosen. Please choose a sector below.");
    expect(note.textContent).not.toContain("not-a-sector"); // nothing from the link is repeated
    expect(note.nextElementSibling?.id).toBe("sector-fixed"); // above the sector question
  });
  it("a link with an open and a closed sector keeps the open one and says one was left out; an open sector alone says nothing (0.1.16)", async () => {
    await at("?sector=education,old-sector");
    expect(chipNames()).toEqual(["Education"]);
    expect(q("#sector-gone").hidden).toBe(false);
    expect(q("#sector-gone").textContent).toBe("One of the sectors in the link you followed is not open for contributions right now, so it is not included.");
    await at("?sector=education");
    expect(document.getElementById("sector-gone")).toBeNull(); // only made when needed: the page's markup stays as before
    await at("");
    expect(document.getElementById("sector-gone")).toBeNull();
  });
  it("the preset sector is sent; after sending, the page is ready again for the same sector", async () => {
    await at("?sector=agriculture-dairy", SIX, (c) => c.method === "POST" && c.path === "/api/contributions" ? reply({ success: true, id: 42, status: "draft" }, 201) : c.path === "/api/contributions/42/submit" ? reply({ success: true, id: 42, status: "pending_review" }) : undefined);
    chooseType("problem");
    field("title").value = "Weekend robotics club"; field("description").value = "A free weekend club where students build simple robots.";
    const p = q<HTMLInputElement>('#choices input[value="Projects"]'); p.checked = true; p.dispatchEvent(new Event("change"));
    await submit();
    expect(calls.find((c) => c.method === "POST" && c.path === "/api/contributions")!.body.sectors).toEqual(["agriculture-dairy"]);
    expect(calls.find((c) => c.method === "POST" && c.path === "/api/contributions")!.body.fromSectorPage).toBe(true); // where it was started is recorded
    expect(q("#message").textContent).toContain("sent for review");
    expect(q("#sector-fixed").hidden).toBe(true); expect(box("agriculture-dairy").checked).toBe(true); // ready again: the same sector, as a chip
    expect(chipNames()).toEqual(["Agriculture & Dairy"]);
  });
  it("an answer with no sectors says none are set up; a failed answer says WHY (0.1.15); every case keeps the list closed", async () => {
    const status = () => q("#sector-status").textContent;
    const closed = () => { expect(q<HTMLButtonElement>("#sector-toggle").disabled).toBe(true); expect(q("#sector-status").hidden).toBe(false); };
    await at("", { success: true, sectors: [] });
    expect(status()).toBe("No sectors are set up yet. Please try again later."); closed();
    // the app's database lacks the sector tables (migration 012 not applied there): reloading cannot help, so it is not suggested
    await at("", { success: false, error: "NOT_SET_UP", message: "The Contribute hub is not set up yet." }, undefined, 503);
    expect(status()).toBe("Sectors could not be loaded: RoboValley's database is missing an update (NOT_SET_UP). Reloading will not help; please tell the RoboValley team."); closed();
    // too many requests from this network: the app's 429 says how long to wait
    await at("", { success: false, error: "RATE_LIMITED", retryAfter: 23 }, undefined, 429);
    expect(status()).toBe("Sectors could not be loaded: too many requests from your network right now. Please reload the page in 23 seconds."); closed();
    await at("", { success: false, error: "RATE_LIMITED", retryAfter: 1 }, undefined, 429);
    expect(status()).toMatch(/in 1 second\.$/);
    await at("", { success: false, error: "RATE_LIMITED" }, undefined, 429); // no retryAfter: a minute, the app's window
    expect(status()).toMatch(/in 60 seconds\.$/);
    // any other error: its code and HTTP status
    await at("", { success: false, error: "SERVER_ERROR", message: "The numbers are not available right now. Please try again." }, undefined, 500);
    expect(status()).toBe("Sectors could not be loaded: RoboValley answered with an error (SERVER_ERROR, HTTP 500). Please reload the page; if it keeps happening, please tell the RoboValley team."); closed();
    await at("", { success: false, error: "<b>not a code</b>" }, undefined, 502); // only a plain error code is ever repeated
    expect(status()).toBe("Sectors could not be loaded: RoboValley answered with an error (HTTP 502). Please reload the page; if it keeps happening, please tell the RoboValley team.");
    // no answer: the connection failed, or the browser blocked the answer (an answer without the CORS header, a platform's time-out page)
    await at("", SIX, (c) => { if (c.path === "/api/contributions/sectors") throw new TypeError("Failed to fetch"); return undefined; });
    expect(status()).toBe("Sectors could not be loaded: RoboValley did not answer (the connection failed or the answer was blocked). Please check your connection and reload the page."); closed();
    expect(document.body.textContent).not.toContain("Sectors could not be loaded. Please reload the page."); // the old one-for-all sentence
  });
  it("sending while the list could not be loaded repeats the same reason under the form (0.1.15)", async () => {
    await at("", { success: false, error: "NOT_SET_UP" }, undefined, 503);
    chooseType("problem");
    field("title").value = "Weekend robotics club"; field("description").value = "A free weekend club where students build simple robots.";
    const p = q<HTMLInputElement>('#choices input[value="Projects"]'); p.checked = true; p.dispatchEvent(new Event("change"));
    await submit();
    expect(q("#message").textContent).toBe("Sectors could not be loaded: RoboValley's database is missing an update (NOT_SET_UP). Reloading will not help; please tell the RoboValley team.");
    expect(calls.some((c) => c.method === "POST")).toBe(false); // nothing is sent without a sector
  });
});

describe("0.1.11 (P3): which robot is it about", () => {
  const SECTORS_R = { success: true, sectors: [
    { slug: "agriculture-dairy", name: "Agriculture & Dairy", robots: [{ slug: "milking-robots", name: "Milking robots" }, { slug: "drone-sprayers", name: "Drone sprayers" }] },
    { slug: "education", name: "Education", robots: [] },
    { slug: "healthcare", name: "Healthcare", robots: [{ slug: "pharmacy-robots", name: "Pharmacy robots" }] },
  ] };
  const created = (c: Call) => (c.path === "/api/contributions" && c.method === "POST" ? reply({ success: true, id: 41, status: "draft" }, 201) : c.path.endsWith("/submit") ? reply({ success: true, id: 41, status: "pending_review" }) : undefined);
  const withRobots = (extra: (c: Call) => Response | undefined = () => undefined) => routes((c) => extra(c) ?? (c.path === "/api/contributions/sectors" ? reply(SECTORS_R) : undefined));
  const at = async (search: string, extra?: (c: Call) => Response | undefined) => { history.replaceState(null, "", "/contribute-now/" + search); await run(withRobots(extra)); };
  afterEach(() => history.replaceState(null, "", "/"));
  const tick = (slug: string, on = true) => { const b = q<HTMLInputElement>(`#sector-choices input[value="${slug}"]`); b.checked = on; b.dispatchEvent(new Event("change")); };
  const selects = () => Array.from(document.querySelectorAll<HTMLSelectElement>("#robot-choices select")).map((s) => ({ sector: s.getAttribute("data-sector"), label: (s.parentElement as HTMLLabelElement).firstChild!.textContent, options: Array.from(s.options).map((o) => o.textContent), value: s.value }));
  const choose = (sector: string, robot: string) => { const s = q<HTMLSelectElement>(`#robot-choices select[data-sector="${sector}"]`); s.value = robot; s.dispatchEvent(new Event("change")); };
  const NO_LONGER = 'That robot type is no longer offered for Agriculture & Dairy. Choose another, or "Not sure".';
  const fill = () => {
    chooseType("problem");
    field("title").value = "Robots in the milking shed"; field("description").value = "Cows are milked by hand every morning before school.";
    const p = q<HTMLInputElement>('#choices input[value="Projects"]'); p.checked = true; p.dispatchEvent(new Event("change"));
  };

  it("nothing is asked until a sector with robot types is chosen; a sector without robot types asks nothing", async () => {
    await at("");
    expect(q("#robot-field").hidden).toBe(true);
    tick("education");
    expect(q("#robot-field").hidden).toBe(true); expect(selects()).toEqual([]);
  });
  it("one list per chosen sector that has robot types: the sector's name, 'Not sure' first and chosen, then the robots in the admins' order", async () => {
    await at("");
    tick("agriculture-dairy"); tick("education"); tick("healthcare");
    expect(q("#robot-field").hidden).toBe(false);
    expect(q("#robot-field legend").textContent).toBe("Which robot is it about? · Optional");
    expect(selects()).toEqual([
      { sector: "agriculture-dairy", label: "Agriculture & Dairy", options: ["Not sure", "Milking robots", "Drone sprayers"], value: "" },
      { sector: "healthcare", label: "Healthcare", options: ["Not sure", "Pharmacy robots"], value: "" },
    ]);
  });
  it("sends one answer per chosen sector ('' = Not sure, also for a sector without robot types) and fromRobotPage false", async () => {
    await at("", created);
    fill(); tick("agriculture-dairy"); tick("education"); tick("healthcare");
    choose("agriculture-dairy", "drone-sprayers");
    await submit();
    const create = calls.find((c) => c.path === "/api/contributions" && c.method === "POST")!;
    expect(create.body.robots).toEqual({ "agriculture-dairy": "drone-sprayers", education: "", healthcare: "" });
    expect(create.body.fromRobotPage).toBe(false);
  });
  it("a choice survives ticking another sector; unticking a sector drops its question and its answer", async () => {
    await at("", created);
    fill(); tick("agriculture-dairy"); choose("agriculture-dairy", "milking-robots");
    tick("healthcare");
    expect(selects().map((s) => [s.sector, s.value])).toEqual([["agriculture-dairy", "milking-robots"], ["healthcare", ""]]);
    tick("agriculture-dairy", false);
    expect(selects().map((s) => s.sector)).toEqual(["healthcare"]);
    await submit();
    expect(calls.find((c) => c.path === "/api/contributions" && c.method === "POST")!.body.robots).toEqual({ healthcare: "" });
  });
  it("from a robot card (?sector=agriculture-dairy&robot=milking-robots): the sector is chosen (a chip, 0.1.19) and the robot is fixed text, sent with fromRobotPage", async () => {
    await at("?sector=agriculture-dairy&robot=milking-robots", created);
    expect(Array.from(document.querySelectorAll("#sector-chips .chip")).map((c) => c.firstChild!.textContent)).toEqual(["Agriculture & Dairy"]);
    expect(q("#sector-fixed").hidden).toBe(true);
    expect(q("#robot-fixed").hidden).toBe(false); expect(q("#robot-fixed").textContent).toBe("Robot · Milking robots");
    expect(selects()).toEqual([]);
    fill(); await submit();
    const create = calls.find((c) => c.path === "/api/contributions" && c.method === "POST")!;
    expect(create.body.robots).toEqual({ "agriculture-dairy": "milking-robots" });
    expect(create.body.fromRobotPage).toBe(true);
    expect(create.body.fromSectorPage).toBe(true);
  });
  it("0.1.19: from a robot card, removing that sector's chip drops the fixed robot: no fromRobotPage, no answer for it", async () => {
    await at("?sector=agriculture-dairy&robot=milking-robots", created);
    fill(); tick("healthcare"); tick("agriculture-dairy", false);
    expect(q("#robot-fixed").hidden).toBe(true);
    await submit();
    const create = calls.find((c) => c.path === "/api/contributions" && c.method === "POST")!;
    expect(create.body.sectors).toEqual(["healthcare"]);
    expect(create.body.robots).toEqual({ healthcare: "" });
    expect(create.body.fromRobotPage).toBe(false); // the robot card's sector is no longer in it
  });
  it("a robot that is not one of that sector's robots, a bad value, or several sectors: the normal question, nothing fixed", async () => {
    for (const s of ["?sector=agriculture-dairy&robot=pharmacy-robots", "?sector=agriculture-dairy&robot=Milking", "?sector=agriculture-dairy,healthcare&robot=milking-robots", "?robot=milking-robots"]) {
      await at(s);
      expect(q("#robot-fixed").hidden, s).toBe(true);
    }
    await at("?sector=agriculture-dairy&robot=pharmacy-robots");
    expect(selects().map((x) => [x.sector, x.value])).toEqual([["agriculture-dairy", ""]]);
  });
  it("a robot type switched off since the page loaded: the app's message points at the robot question", async () => {
    await at("", (c) => (c.path === "/api/contributions" && c.method === "POST" ? reply({ success: false, error: "VALIDATION_FAILED", message: "Please fix the highlighted fields.", fieldErrors: { robots: NO_LONGER } }, 400) : undefined));
    fill(); tick("agriculture-dairy"); choose("agriculture-dairy", "milking-robots");
    await submit();
    expect(q<HTMLSelectElement>("#robot-choices select").validationMessage).toBe(NO_LONGER);
  });

  const SAVED_R = {
    id: 56, status: "changes_requested", type: "problem", typeChosen: true, title: "Robots in the milking shed", description: "Cows are milked by hand every morning before school.",
    directory: [{ category: "Projects", remarks: "", links: [] }], sectors: ["agriculture-dairy", "healthcare"], photos: [], contact: null, shareContact: false,
    robots: [{ sector: "agriculture-dairy", slug: "old-milker", name: "Old milker", active: false }, { sector: "healthcare", slug: "pharmacy-robots", name: "Pharmacy robots", active: true }],
  };
  const MINE_R = { ...MINE, items: [{ id: 56, title: "Robots in the milking shed", status: "changes_requested", statusLabel: "Changes requested", sectors: [], note: "Add the district.", replies: [] }] };
  const openEditOf = async (contribution: Record<string, unknown>, search = "") => {
    history.replaceState(null, "", "/contribute-now/" + search);
    await run(withRobots((c) => (c.path === "/api/contributions/mine" ? reply(MINE_R) : c.path === "/api/contributions/56" && c.method === "GET" ? reply({ success: true, contribution }) : c.method === "PATCH" ? reply({ success: true, id: 56, status: "changes_requested" }) : c.path.endsWith("/submit") ? reply({ success: true, id: 56, status: "pending_review" }) : undefined)));
    (document.querySelector("#history button.rv-c2-edit") as HTMLButtonElement).click();
    await flush();
  };
  it("Edit shows the saved robots; one switched off since stays chosen, marked (no longer offered), and is sent back unchanged", async () => {
    await openEditOf(SAVED_R);
    expect(selects()).toEqual([
      { sector: "agriculture-dairy", label: "Agriculture & Dairy", options: ["Not sure", "Milking robots", "Drone sprayers", "Old milker (no longer offered)"], value: "old-milker" },
      { sector: "healthcare", label: "Healthcare", options: ["Not sure", "Pharmacy robots"], value: "pharmacy-robots" },
    ]);
    await submit();
    const patch = calls.find((c) => c.method === "PATCH")!;
    expect(patch.body.robots).toEqual({ "agriculture-dairy": "old-milker", healthcare: "pharmacy-robots" });
    expect(patch.body.fromRobotPage).toBe(false); // only ever said when the item is created
  });
  it("Edit of an item started from a robot card: its sector is a chip in the list (0.1.19) and the robot stays fixed text while that sector is chosen, wherever Edit is opened", async () => {
    const one = { ...SAVED_R, sectors: ["agriculture-dairy"], fromSectorPage: true, fromRobotPage: true, robots: [{ sector: "agriculture-dairy", slug: "milking-robots", name: "Milking robots", active: true }] };
    await openEditOf(one, "?sector=healthcare");
    expect(q("#sector-fixed").hidden).toBe(true); expect(q("#sector-picker").hidden).toBe(false);
    expect(q("#sector-chips").textContent).toBe("Agriculture & Dairy×");
    expect(q("#robot-fixed").textContent).toBe("Robot · Milking robots");
    expect(selects()).toEqual([]);
    await submit();
    expect(calls.find((c) => c.method === "PATCH")!.body.robots).toEqual({ "agriculture-dairy": "milking-robots" });
  });
  it("in Edit, moving a robot card's item to another sector drops the fixed robot and asks that sector's question instead", async () => {
    const one = { ...SAVED_R, sectors: ["agriculture-dairy"], fromSectorPage: true, fromRobotPage: true, robots: [{ sector: "agriculture-dairy", slug: "milking-robots", name: "Milking robots", active: true }] };
    await openEditOf(one);
    (q("#sector-chips .chip button") as HTMLButtonElement).click(); // removes Agriculture & Dairy
    tick("healthcare");
    expect(q("#robot-fixed").hidden).toBe(true);
    expect(selects()).toEqual([{ sector: "healthcare", label: "Healthcare", options: ["Not sure", "Pharmacy robots"], value: "" }]);
    await submit();
    const patch = calls.find((c) => c.method === "PATCH")!;
    expect(patch.body.sectors).toEqual(["healthcare"]);
    expect(patch.body.robots).toEqual({ healthcare: "" });
  });
  it("Cancel editing goes back to the page's own robot card", async () => {
    await openEditOf(SAVED_R, "?sector=agriculture-dairy&robot=drone-sprayers");
    expect(q("#robot-fixed").hidden).toBe(true); // the item was started on the general page: its lists, not the page's robot
    (Array.from(document.querySelectorAll<HTMLButtonElement>("#rv-c2-editing button")).find((b) => b.textContent === "Cancel editing"))!.click();
    expect(q("#robot-fixed").textContent).toBe("Robot · Drone sprayers");
  });
  it("an older app (no robots in the sector list): nothing is asked and every answer is Not sure", async () => {
    history.replaceState(null, "", "/contribute-now/?sector=agriculture-dairy&robot=milking-robots");
    await run(routes(created));
    expect(q("#robot-field").hidden).toBe(true);
    fill(); await submit();
    const create = calls.find((c) => c.path === "/api/contributions" && c.method === "POST")!;
    expect(create.body.robots).toEqual({ "agriculture-dairy": "" });
    expect(create.body.fromRobotPage).toBe(false);
  });
});
