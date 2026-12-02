// @vitest-environment jsdom
// The "Share Your Idea" form (public/cw/js/form.js) in a browser-like DOM with the mock adapter: what shows when, the automatic
// resource ID, the robot list following the sector, all errors in one red notice, the success message, and sign-in / reviewer notes.
import { beforeEach, describe, expect, it } from "vitest";
import { mount, safeBack } from "../public/cw/js/form.js";
import { validateContributeReturn } from "../src/lib/contributeReturnTo";
import { MockAdapter } from "../public/cw/js/api.js";
import { MESSAGES } from "../public/cw/js/lists.js";

const SECTORS = [{ slug: "agriculture-dairy", name: "Agriculture & Dairy", robots: [{ slug: "weeding-robots", name: "Weeding robots" }, { slug: "milking-robots", name: "Milking robots" }] }, { slug: "healthcare", name: "Healthcare", robots: [] }];
const tick = () => new Promise((r) => setTimeout(r, 0));
let el: HTMLElement, mock: MockAdapter;
const $ = (s: string) => el.querySelector(s) as HTMLInputElement;
const choose = (name: string, value: string) => { const i = el.querySelector(`input[name="${name}"][value="${value}"]`) as HTMLInputElement; i.checked = true; i.dispatchEvent(new Event("change", { bubbles: true })); };
const type = (sel: string, v: string) => { const i = $(sel); i.value = v; i.dispatchEvent(new Event("input", { bubbles: true })); i.dispatchEvent(new Event("change", { bubbles: true })); };
const submit = async () => { (el.querySelector("form") as HTMLFormElement).dispatchEvent(new Event("submit", { cancelable: true, bubbles: true })); for (let i = 0; i < 5; i++) await tick(); };
async function open(opts: Record<string, unknown> = {}, query = "") {
  el = document.createElement("div"); document.body.innerHTML = ""; document.body.appendChild(el);
  mock = new MockAdapter({ sectors: SECTORS, me: { name: "Ananya R.", type: "Student", minor: false } });
  await mount(el, { adapter: mock, query: new URLSearchParams(query), ...opts });
}

beforeEach(() => { document.body.innerHTML = ""; });

describe("the form", () => {
  it("shows the demo's wording; name and type are read-only from the profile", async () => {
    await open();
    expect(el.textContent).toContain("Share Your Idea");
    expect(el.textContent).toContain("Students, parents, guardians, teachers and anyone else can suggest a new idea or improve something already on RoboValley. Submissions are reviewed before anything is made public.");
    for (const t of ["What would you like to do?", "Your name", "I am a", "Category", "Sector", "Robot type", "Idea title", "Describe your idea", "Photo / attachment", "Reference links", "Suitable for", "Suggested path", "Earn path is for learners 18 and above. Not sure? Leave it: the moderator will set it."]) expect(el.textContent).toContain(t);
    expect($("#rv-f-name").value).toBe("Ananya R."); expect($("#rv-f-name").readOnly).toBe(true);
    expect($("#rv-f-type").value).toBe("Student"); expect($("#rv-f-type").readOnly).toBe(true);
    expect(($('input[name="rv-kind"]:checked') as HTMLInputElement).value).toBe("New idea");
  });
  it("resource box: hidden for a new idea until ticked; always shown for a change (acceptance 2)", async () => {
    await open();
    const box = () => (el.querySelector("[data-refbox]") as HTMLElement).hidden, row = () => (el.querySelector("[data-refers-row]") as HTMLElement).hidden;
    expect([box(), row()]).toEqual([true, false]);
    const tickBox = $('input[name="rv-refers"]'); tickBox.checked = true; tickBox.dispatchEvent(new Event("change", { bubbles: true }));
    expect(box()).toBe(false);
    for (const k of ["Modification", "Suggestion", "Enhancement of existing feature"]) { choose("rv-kind", k); expect([box(), row()]).toEqual([false, true]); }
  });
  it("the resource ID follows the path and the type, read-only", async () => {
    await open();
    choose("rv-kind", "Modification");
    type("#rv-f-rpath", "Robots by Sector › Agriculture & Dairy › Weeding robots");
    expect($("#rv-f-rid").value).toBe("rv_robot_type · weeding-robots");
    type("#rv-f-rtype", "Sector page");
    expect($("#rv-f-rid").value).toBe("rv_sector · weeding-robots");
    type("#rv-f-rpath", "");
    expect($("#rv-f-rid").value).toBe("");
    expect($("#rv-f-rid").readOnly).toBe(true);
  });
  it("sector is optional (Not sure first) and the robot list follows it; ?sector= preselects it", async () => {
    await open();
    expect($("#rv-f-sector").value).toBe("not-sure");
    expect(Array.from(($("#rv-f-robot") as unknown as HTMLSelectElement).options).map((o) => o.textContent)).toEqual(["Not sure"]);
    type("#rv-f-sector", "agriculture-dairy");
    expect(Array.from(($("#rv-f-robot") as unknown as HTMLSelectElement).options).map((o) => o.textContent)).toEqual(["Not sure", "Weeding robots", "Milking robots"]);
    await open({}, "sector=healthcare");
    expect($("#rv-f-sector").value).toBe("healthcare");
  });
  it("a link to a sector that is not open (archived, switched off) or unknown says so under the question and leaves Not sure (1.6.1)", async () => {
    await open({}, "sector=not-a-sector");
    expect($("#rv-f-sector").value).toBe("not-sure");
    const note = document.getElementById("rv-f-sector-gone")!;
    expect(note.textContent).toBe("The sector in the link you followed is not open for contributions right now, so it is not chosen. Choose another one, or leave “Not sure”.");
    expect(note.getAttribute("role")).toBe("status");
    expect($("#rv-f-sector").getAttribute("aria-describedby")).toBe("rv-f-sector-gone"); // read out with the question
    expect(note.textContent).not.toContain("not-a-sector"); // nothing from the link is repeated
    await open({}, "sector=healthcare");
    expect(document.getElementById("rv-f-sector-gone")).toBeNull();
    expect($("#rv-f-sector").getAttribute("aria-describedby")).toBeNull();
    await open();
    expect(document.getElementById("rv-f-sector-gone")).toBeNull();
  });
  it("shows every problem together: a red list at the top and a message at each field (acceptance 3); sends nothing, keeps what was typed", async () => {
    await open();
    choose("rv-kind", "Suggestion");
    type("#rv-f-rpath", ""); type("#rv-f-rurl", "nope");
    (el.querySelector(".rv-ref-remark") as HTMLInputElement).value = "a remark without a link";
    await submit();
    const box = el.querySelector(".rv-err-summary") as HTMLElement;
    expect(box.getAttribute("role")).toBe("alert");
    expect(box.querySelector(".rv-err-summary-title")!.textContent).toBe("⚠ 6 things need your attention before you can send");
    expect([...box.querySelectorAll("li")].map((li) => li.textContent)).toEqual([
      "Resource path – This field is not completed yet",
      "Link to that page – Please enter a valid link (it starts with https:// or http://)",
      "What should change? – This field is not completed yet",
      "Idea title – This field is not completed yet",
      "Describe your idea – This field is not completed yet",
      "Reference link 1 – Add the link this remark is about",
    ]);
    for (const id of ["#rv-f-rpath", "#rv-f-rurl", "#rv-f-change", "#rv-f-title", "#rv-f-desc"]) {
      const input = $(id) as HTMLElement;
      expect(input.getAttribute("aria-invalid"), id).toBe("true");
      const msg = el.querySelector("#" + input.getAttribute("aria-describedby")!.split(" ").pop()) as HTMLElement;
      expect(msg.classList.contains("rv-err-msg"), id).toBe(true);
      expect(input.nextElementSibling).toBe(msg); // right under the field
    }
    expect(document.activeElement).toBe($("#rv-f-rpath")); // the first problem has the focus
    expect(($("#rv-f-rurl") as HTMLInputElement).value).toBe("nope"); // nothing typed is lost
    expect(mock.items.length).toBe(0);
    // fixing a field clears its message at once, and its line in the list
    type("#rv-f-title", "Robot that picks up plastic");
    $("#rv-f-title").dispatchEvent(new Event("input", { bubbles: true }));
    expect($("#rv-f-title").hasAttribute("aria-invalid")).toBe(false);
    expect(box.querySelector(".rv-err-summary-title")!.textContent).toBe("⚠ 5 things need your attention before you can send");
  });
  it("a problem in one reference link is shown at THAT row: its message under the row, only that row marked, not the whole Reference links box (header re-raise review)", async () => {
    await open();
    (el.querySelector("[data-add-ref]") as HTMLButtonElement).click();
    const rows = [...el.querySelectorAll<HTMLElement>(".rv-refrow")];
    expect(rows).toHaveLength(2);
    (rows[0].querySelector(".rv-ref-url") as HTMLInputElement).value = "https://example.org/good";
    (rows[1].querySelector(".rv-ref-url") as HTMLInputElement).value = "www.x";
    await submit();
    const bad = rows[1].querySelector(".rv-ref-url") as HTMLInputElement, good = rows[0].querySelector(".rv-ref-url") as HTMLInputElement;
    expect(bad.getAttribute("aria-invalid")).toBe("true");
    const msg = el.querySelector("#" + bad.getAttribute("aria-describedby")!.split(" ").pop()) as HTMLElement;
    expect(msg.classList.contains("rv-err-msg")).toBe(true);
    expect(msg.parentElement).toBe(rows[1]); // inside the second row (the CSS puts it under the whole row)
    expect(rows[1].classList.contains("rv-err-field")).toBe(true);
    expect(rows[0].classList.contains("rv-err-field")).toBe(false);
    expect(good.hasAttribute("aria-invalid")).toBe(false);
    expect(rows[1].closest("fieldset")!.classList.contains("rv-err-field")).toBe(false); // not the whole box
    expect(bad.value).toBe("www.x"); // nothing typed is lost
  });
  it("reference rows: + Add another link adds a row; removing the last row leaves one empty row", async () => {
    await open();
    (el.querySelector("[data-add-ref]") as HTMLButtonElement).click();
    expect(el.querySelectorAll(".rv-refrow").length).toBe(2);
    el.querySelectorAll<HTMLButtonElement>(".rv-rm").forEach((b) => b.click());
    expect(el.querySelectorAll(".rv-refrow").length).toBe(1);
    expect((el.querySelector(".rv-ref-url") as HTMLInputElement).value).toBe("");
  });
  it("on success says the RV number and that it is not public, then clears the form", async () => {
    await open();
    type("#rv-f-title", "Robot that picks up plastic from beaches");
    type("#rv-f-desc", "A small robot that drives on the beach and picks up plastic.");
    choose("rv-cat", "Robotics");
    await submit();
    expect(el.querySelector(".rv-n-ok")!.innerHTML).toBe("Thank you! Your new idea <b>RV-1025</b> has been submitted for review. It is <b>not public</b> until an Admin publishes it.");
    expect(mock.items[0].status).toBe("submitted");
    expect($("#rv-f-title").value).toBe("");
    expect($("#rv-f-name").value).toBe("Ananya R.");
  });
  it("refuses a file that is not really a JPEG, PNG or PDF before sending it", async () => {
    await open({ sample: true });
    const fake = new File([new TextEncoder().encode("GIF89a....")], "photo.png", { type: "image/png" });
    Object.defineProperty($("#rv-f-file"), "files", { value: [fake] });
    await submit();
    expect($("#rv-f-file").getAttribute("aria-invalid")).toBe("true");
    expect($("#rv-f-file").nextElementSibling!.textContent).toBe("⚠ Only JPG, PNG or PDF files are allowed (max 4 MB)");
    expect(mock.items.length).toBe(0);
  });
  it("signed out: asks to sign in (with the way back); a reviewer is told they review", async () => {
    el = document.createElement("div"); document.body.appendChild(el);
    const out = { me: async () => ({ signedIn: false }), formConfig: async () => ({ sectors: [] }), loginUrl: (b: string) => "https://app.example/login?returnTo=" + encodeURIComponent(b) };
    await mount(el, { adapter: out as never, query: new URLSearchParams("") });
    expect(el.textContent).toContain(MESSAGES.signIn);
    expect((el.querySelector("a.rv-btn") as HTMLAnchorElement).href).toMatch(/^https:\/\/app\.example\/login\?returnTo=/);
    const rev = { me: async () => ({ signedIn: true, reviewer: true, name: "M", type: "T" }), formConfig: async () => ({ sectors: [] }), loginUrl: () => "#" };
    await mount(el, { adapter: rev as never, query: new URLSearchParams("") });
    expect(el.textContent).toContain(MESSAGES.reviewerCannot);
    expect(el.querySelector("form")).toBeNull();
  });
});

describe("1.9.0: administrators and moderators never see the member form", () => {
  const SITE = { protocol: "https:", origin: "https://site.example", pathname: "/share-your-idea/", search: "", href: "https://site.example/share-your-idea/" };
  const reviewer = (base: string) => ({ base, me: async () => ({ signedIn: true, reviewer: true, name: "M", type: "T" }), formConfig: async () => ({ sectors: SECTORS }), loginUrl: () => "#" });
  it("nothing of the form shows; the whole page is sent on to the app's /contribute (it opens Moderation), with the link's context", async () => {
    document.body.className = "rv-contrib-checking";
    el = document.createElement("div"); document.body.appendChild(el);
    const went: string[] = [];
    const query = new URLSearchParams("sector=agriculture-dairy&field=milking-robots&source=directory&return_to=https%3A%2F%2Fsite.example%2Frobovalley-directory%2Fagriculture%2F");
    await mount(el, { adapter: reviewer("https://app.example/") as never, location: SITE, query, navigate: (u: string) => went.push(u), fallbackMs: 60 } as never);
    expect(went).toHaveLength(1);
    const to = new URL(went[0]);
    expect(to.origin + to.pathname).toBe("https://app.example/contribute");
    expect(Object.fromEntries(to.searchParams)).toEqual({ sector: "agriculture-dairy", field: "milking-robots", source: "directory", return_to: "https://site.example/robovalley-directory/agriculture/", form: "https://site.example/share-your-idea/" });
    expect(el.textContent!.trim()).toBe(""); // no heading, no frame, no message while the browser leaves
    expect(el.querySelector("form, h2")).toBeNull();
    expect(document.body.classList.contains("rv-contrib-checking")).toBe(true); // the page's own heading stays hidden too
    // the last resort, only if the browser stayed: the note, with "Go to Moderation"
    await new Promise((r) => setTimeout(r, 90));
    expect(el.textContent).toContain(MESSAGES.reviewerCannot);
    expect((Array.from(el.querySelectorAll("a")).find((a) => a.textContent === "Go to Moderation") as HTMLAnchorElement).href).toBe("https://app.example/admin/moderation");
    expect(document.body.classList.contains("rv-contrib-checking")).toBe(false);
    document.body.className = "";
  });
  it("while the browser is already leaving for Moderation (a slow answer), the fallback note never shows: nothing of the form is painted", async () => {
    document.body.className = "rv-contrib-checking";
    el = document.createElement("div"); document.body.appendChild(el);
    await mount(el, { adapter: reviewer("https://app.example/") as never, location: SITE, query: new URLSearchParams("sector=agriculture-dairy"),
      navigate: () => window.dispatchEvent(new Event("beforeunload")), fallbackMs: 40 } as never);
    await new Promise((r) => setTimeout(r, 90));
    expect(el.textContent!.trim()).toBe("");
    expect(document.body.classList.contains("rv-contrib-checking")).toBe(true);
    expect(document.body.classList.contains("rv-contrib-leaving")).toBe(true); // the stylesheet's 5-second safety reveal never comes
    document.body.className = "";
  });
  it("a member: the page is shown at once (rv-contrib-checking removed) and nothing is redirected", async () => {
    document.body.className = "rv-contrib-checking";
    await open({ location: SITE, navigate: () => { throw new Error("must not navigate"); } });
    expect(el.querySelector("form")).not.toBeNull();
    expect(document.body.classList.contains("rv-contrib-checking")).toBe(false);
    document.body.className = "";
  });
  it("without an app address (the standalone demo) the note shows at once, without a link to a Moderation that does not exist", async () => {
    el = document.createElement("div"); document.body.appendChild(el);
    await mount(el, { adapter: reviewer("") as never, query: new URLSearchParams(""), navigate: () => { throw new Error("must not navigate"); } } as never);
    expect(el.textContent).toContain(MESSAGES.reviewerCannot);
    expect(Array.from(el.querySelectorAll("a")).some((a) => a.textContent === "Go to Moderation")).toBe(false);
  });
});

describe("signing in from a sector page's button, and coming back", () => {
  const SITE = "http://127.0.0.1:8099";
  const FROM = `${SITE}/robots-by-sector/agriculture-dairy/`;
  // what a field button on a sector page opens (fields.js hrefFor): the sector, the field, the resource path and the way back
  const opened = new URL(`${SITE}/share-your-idea/`);
  for (const [k, v] of [["sector", "agriculture-dairy"], ["field", "milking-robots"], ["resource_path", "Robots by Sector › Agriculture and Dairy › Milking robots"], ["resource_url", FROM], ["return_to", FROM]]) opened.searchParams.set(k, v);
  const store = () => { const m = new Map<string, string>(); return { m, getItem: (k: string) => m.get(k) ?? null, setItem: (k: string, v: string) => void m.set(k, v), removeItem: (k: string) => void m.delete(k) }; };

  it("signed out: the Sign in link comes back to an address the app accepts; after signing in the field, path and way back are all there", async () => {
    const storage = store();
    el = document.createElement("div"); document.body.appendChild(el);
    const out = { me: async () => ({ signedIn: false }), formConfig: async () => ({ sectors: SECTORS }), loginUrl: (b: string) => "https://app.example/login?returnTo=" + encodeURIComponent(b) };
    await mount(el, { adapter: out as never, location: opened as never, storage });
    const returnTo = new URL((el.querySelector("a.rv-btn") as HTMLAnchorElement).href).searchParams.get("returnTo")!;
    // the app's own check of a return address (the sign-in page sends the visitor back only if it passes)
    expect(validateContributeReturn(returnTo, `${SITE}/`, "/share-your-idea/")).toBe(`${SITE}/share-your-idea/?sector=agriculture-dairy&robot=milking-robots`);
    expect(validateContributeReturn(opened.toString(), `${SITE}/`, "/share-your-idea/")).toBeNull(); // why: the full address would be refused
    // back from the sign-in page, signed in
    el = document.createElement("div"); document.body.innerHTML = ""; document.body.appendChild(el);
    mock = new MockAdapter({ sectors: SECTORS, me: { name: "Ananya R.", type: "Student", minor: false } });
    await mount(el, { adapter: mock, location: new URL(returnTo) as never, storage });
    expect($("#rv-f-sector").value).toBe("agriculture-dairy");
    expect($("#rv-f-robot").value).toBe("milking-robots");
    expect((el.querySelector('input[name="rv-refers"]') as HTMLInputElement).checked).toBe(true);
    expect($("#rv-f-rpath").value).toBe("Robots by Sector › Agriculture and Dairy › Milking robots");
    expect(storage.m.size).toBe(0); // used once
    type("#rv-f-title", "Milking robot that texts the farmer"); type("#rv-f-desc", "It sends a text when a cow looks unwell."); choose("rv-cat", "Robotics");
    await submit();
    expect((el.querySelector("[data-msg] a.rv-back") as HTMLAnchorElement).getAttribute("href")).toBe(FROM);
  });
  it("only the same sector's kept values come back, and a page opened with its own values keeps them", async () => {
    const storage = store();
    el = document.createElement("div"); document.body.appendChild(el);
    const out = { me: async () => ({ signedIn: false }), formConfig: async () => ({ sectors: SECTORS }), loginUrl: (b: string) => b };
    await mount(el, { adapter: out as never, location: opened as never, storage });
    mock = new MockAdapter({ sectors: SECTORS, me: { name: "Ananya R.", type: "Student", minor: false } });
    await mount(el, { adapter: mock, location: new URL(`${SITE}/share-your-idea/?sector=healthcare`) as never, storage });
    expect($("#rv-f-sector").value).toBe("healthcare");
    expect((el.querySelector('input[name="rv-refers"]') as HTMLInputElement).checked).toBe(false);
    await mount(el, { adapter: out as never, location: opened as never, storage });
    await mount(el, { adapter: mock, location: new URL(`${SITE}/share-your-idea/?sector=agriculture-dairy&field=drone-sprayers`) as never, storage });
    expect($("#rv-f-rpath").value).toBe(""); // its own field, not the kept one
  });
  it("\"Back to the page you came from\" never leads to another website", () => {
    const ok = [SITE, "http://127.0.0.1:3041"];
    expect(safeBack("/robots-by-sector/agriculture-dairy/", ok)).toBe("/robots-by-sector/agriculture-dairy/");
    expect(safeBack(FROM, ok)).toBe(FROM);
    expect(safeBack("http://127.0.0.1:3041/dashboard/sectors/agriculture-dairy", ok)).toBe("http://127.0.0.1:3041/dashboard/sectors/agriculture-dairy");
    for (const bad of ["https://evil.example/", "//evil.example/x", "/\\evil.example", "javascript:alert(1)", "data:text/html,x", "http://127.0.0.1:9999/x"]) expect(safeBack(bad, ok), bad).toBe("");
    expect(safeBack(FROM)).toBe(""); // no allowed origins given: only paths
  });
});
