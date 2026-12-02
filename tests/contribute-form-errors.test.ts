// @vitest-environment jsdom
// Part C of the header/contributions/form brief: the current Contribute form (rv-contribution-v2) with the ONE shared error display
// (rv-field-errors.js, made from public/cw/js/field-errors.js), loaded the way WordPress loads them. Every problem in red at its own
// field, a list at the top, the page at the FIRST problem, messages gone once fixed, checked on leaving a field only after a change,
// typed answers kept, the server's answers at their fields, aria-invalid / aria-describedby / role="alert". Network faked.
import { readFileSync } from "node:fs";
import { join } from "node:path";
import { afterEach, describe, expect, it, vi } from "vitest";

const DIR = join(__dirname, "..", "frontend", "wordpress", "plugins", "rv-contribution-v2");
const MARKUP = readFileSync(join(DIR, "assets", "rv-contribution-v2.html"), "utf8");
const SCRIPT = readFileSync(join(DIR, "assets", "rv-contribution-v2.js"), "utf8");
const ERRORS = readFileSync(join(DIR, "assets", "rv-field-errors.js"), "utf8");
const BASE = "https://app.example.test";
const flush = async (n = 20) => { for (let i = 0; i < n; i++) await new Promise((r) => setTimeout(r, 0)); };
const reply = (body: unknown, status = 200) => ({ ok: status < 400, status, json: async () => body }) as Response;
const q = <T extends Element = HTMLElement>(s: string) => document.querySelector(s) as unknown as T;
const field = (name: string) => (q<HTMLFormElement>("#contribute").elements as any)[name] as HTMLInputElement;
const SECTORS = { success: true, sectors: [{ slug: "agriculture-dairy", name: "Agriculture & Dairy" }, { slug: "education", name: "Education" }] };
const MINE = { success: true, contributor: true, counts: {}, items: [] };
let scrolled: Element[] = [];

async function run(server: (path: string, method: string) => Response | undefined = () => undefined) {
  document.body.innerHTML = MARKUP;
  (window as any).RoboValleyApi = { base: BASE };
  delete (window as any).RVFieldErrors;
  scrolled = [];
  (Element.prototype as any).scrollIntoView = function () { scrolled.push(this); };
  (window as any).fetch = vi.fn(async (u: string, o: any = {}) => {
    const path = String(u).replace(BASE, ""), method = o.method ?? "GET";
    return server(path, method) ?? (path === "/api/auth/me" ? reply({ role: "user", firstName: "Asha", stakeholder: "Student" })
      : path === "/api/contributions/sectors" ? reply(SECTORS) : path === "/api/contributions/mine" ? reply(MINE) : reply({ success: false }, 404));
  });
  (0, eval)(ERRORS); // rv-field-errors.js first, as the plugin enqueues it (the form's script depends on it)
  (0, eval)(SCRIPT);
  await flush();
}
const submit = async () => { q<HTMLFormElement>("#contribute").dispatchEvent(new Event("submit", { cancelable: true })); await flush(); };
const summary = () => q(".rv-err-summary");
const items = () => Array.from(document.querySelectorAll(".rv-err-summary li")).map((li) => li.textContent);
const messageOf = (el: Element) => document.getElementById((el.getAttribute("aria-describedby") || "").split(" ").pop() || "")?.textContent ?? "";
function type(el: HTMLInputElement | HTMLTextAreaElement, v: string) { el.value = v; el.dispatchEvent(new Event("input", { bubbles: true })); }
function chooseType(value: string) { const b = q<HTMLInputElement>(`#type-choices input[value="${value}"]`); b.checked = true; b.dispatchEvent(new Event("change", { bubbles: true })); }
function chooseCategory(value = "Projects") { const c = q<HTMLInputElement>(`#choices input[value="${value}"]`); c.checked = true; c.dispatchEvent(new Event("change", { bubbles: true })); }
function chooseSector(slug = "education") { const s = q<HTMLInputElement>(`#sector-choices input[value="${slug}"]`); s.checked = true; s.dispatchEvent(new Event("change", { bubbles: true })); }
function fillValid() { chooseType("problem"); type(field("title"), "Weekend robotics club"); type(field("description"), "A free weekend club where students build simple robots."); chooseCategory(); chooseSector(); }
const PNG = new Uint8Array([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a, 0, 0, 0, 13]);
async function choosePhoto(bytes: Uint8Array, name: string, size?: number) {
  const input = q<HTMLInputElement>("#photo-file");
  const file = new File([bytes as unknown as BlobPart], name);
  if (size) Object.defineProperty(file, "size", { value: size });
  (file as any).slice = () => ({ arrayBuffer: async () => bytes.buffer.slice(0, 16) });
  Object.defineProperty(input, "files", { value: [file], configurable: true });
  input.dispatchEvent(new Event("change", { bubbles: true }));
  await flush();
}

afterEach(() => { vi.restoreAllMocks(); });

describe("the current Contribute form shows every problem at its field (the shared error display)", () => {
  it("loads the shared display (window.RVFieldErrors) and marks the form", async () => {
    await run();
    expect((window as any).RVFieldErrors.REQUIRED).toBe("This field is not completed yet");
    expect(q("#contribute").classList.contains("rv-err-scope")).toBe(true);
    expect(summary()).toBeNull(); // nothing is red before the person does anything
  });

  it("Send with nothing filled in: the list at the top (role=alert), a red message under every required field, the page at the FIRST one, nothing sent", async () => {
    await run();
    await submit();
    const box = summary();
    expect(box.getAttribute("role")).toBe("alert");
    expect(box.querySelector(".rv-err-summary-title")!.textContent).toBe("⚠ 5 things need your attention before you can send");
    expect(items()).toEqual([
      "What would you like to share? – This field is not completed yet",
      "Feature title – This field is not completed yet",
      "Brief description – This field is not completed yet",
      "Directory categories – This field is not completed yet",
      "Sectors – This field is not completed yet",
    ]);
    for (const el of [q("#type-choices input"), field("title"), field("description"), q("#choices input")]) {
      expect(el.getAttribute("aria-invalid")).toBe("true");
      expect(messageOf(el)).toBe("⚠ This field is not completed yet");
    }
    expect(q("#type-field").classList.contains("rv-err-field")).toBe(true); // the field's frame is marked red
    expect(scrolled[0]).toBe(q("#type-field")); // the page goes to the FIRST problem, not to the top
    expect(document.activeElement).toBe(q("#type-choices input"));
    expect((window as any).fetch.mock.calls.some((c: unknown[]) => String(c[0]).endsWith("/api/contributions") && (c[1] as any)?.method === "POST")).toBe(false);
  });

  it("filled in but wrong: the real rule's message (short title, short description, a bad link, a photo without a description)", async () => {
    await run();
    fillValid();
    type(field("title"), "ab");
    type(field("description"), "short");
    const panel = Array.from(document.querySelectorAll(".category-details")).find((p) => !(p as HTMLFieldSetElement).hidden)!;
    (panel.querySelector(".add") as HTMLButtonElement).click();
    const row = panel.querySelector(".references")!.lastElementChild!;
    (row.querySelector("select") as HTMLSelectElement).value = "Website";
    type(row.querySelector("[name=referenceUrl]") as HTMLInputElement, "www.robots");
    type(row.querySelector("[name=referenceGist]") as HTMLInputElement, "Our club page");
    await choosePhoto(PNG, "robot.png");
    await submit();
    expect(items()).toEqual([
      "Feature title – Title must be at least 5 characters",
      "Brief description – Description must be at least 10 characters",
      "Projects, link 1: URL – Please enter a valid link (it starts with https:// or http://)",
      "Photo 1: description – Please add alt text for each photo",
    ]);
    expect(messageOf(field("title"))).toBe("⚠ Title must be at least 5 characters");
    expect(field("title").value).toBe("ab"); // nothing typed is lost
    expect((row.querySelector("[name=referenceUrl]") as HTMLInputElement).value).toBe("www.robots");
  });

  it("a wrong photo file is said at the Photos field at once", async () => {
    await run();
    await choosePhoto(new Uint8Array([0x47, 0x49, 0x46, 0x38, 0x39, 0x61]), "robot.gif");
    expect(q("#photo-file").getAttribute("aria-invalid")).toBe("true");
    expect(messageOf(q("#photo-file"))).toBe("⚠ Only JPG or PNG files are allowed (max 4 MB)");
    await choosePhoto(PNG, "big.png", 5 * 1024 * 1024);
    expect(messageOf(q("#photo-file"))).toBe("⚠ Only JPG or PNG files are allowed (max 4 MB)");
    await choosePhoto(PNG, "ok.png");
    expect(q("#photo-file").hasAttribute("aria-invalid")).toBe(false); // a good photo clears it
  });

  it("a message goes as soon as its field is fixed, and its line in the list; the list goes with the last one", async () => {
    await run();
    await submit();
    type(field("title"), "Weekend robotics club");
    expect(field("title").hasAttribute("aria-invalid")).toBe(false);
    expect(field("title").getAttribute("aria-describedby")).toBe("rv-c2-title-hint"); // the field's own hint stays; only the message went
    expect(summary().querySelector(".rv-err-summary-title")!.textContent).toBe("⚠ 4 things need your attention before you can send");
    chooseType("improve"); type(field("description"), "A free weekend club where students build simple robots."); chooseCategory(); chooseSector();
    expect(summary()).toBeNull();
    expect(document.querySelectorAll(".rv-err-msg").length).toBe(0);
  });

  it("Send while the list of sectors is still loading: Sectors says so (not \"Loading sectors…\"), then what is true once it has come", async () => {
    let release = () => {};
    const held = new Promise<Response>((r) => { release = () => r(reply(SECTORS)); });
    await run((path) => (path === "/api/contributions/sectors" ? (held as unknown as Response) : undefined));
    chooseType("problem"); type(field("title"), "Weekend robotics club"); type(field("description"), "A free weekend club where students build simple robots."); chooseCategory();
    await submit();
    expect(items()).toEqual(["Sectors – The list of sectors is still loading. Please wait a moment, then choose at least one."]);
    release(); await flush();
    expect(items()).toEqual(["Sectors – This field is not completed yet"]); // the message follows the list without a click
    chooseSector();
    expect(summary()).toBeNull();
  });

  it("checked when leaving a field, but only after it was changed: no red before the person touches the form", async () => {
    await run();
    field("title").dispatchEvent(new FocusEvent("focusout", { bubbles: true })); // left without typing
    expect(field("title").hasAttribute("aria-invalid")).toBe(false);
    type(field("title"), "ab");
    field("title").dispatchEvent(new FocusEvent("focusout", { bubbles: true }));
    expect(messageOf(field("title"))).toBe("⚠ Title must be at least 5 characters");
    expect(summary()).toBeNull(); // the list comes with Send
  });

  it("a link in the list moves to its field", async () => {
    await run();
    await submit();
    scrolled = [];
    (summary().querySelectorAll("a")[1] as HTMLAnchorElement).click();
    expect(document.activeElement).toBe(field("title"));
    expect(scrolled.length).toBe(1);
  });

  it("the server's answers at their fields: a title already used in the sector at Title; too many people at the Send button", async () => {
    await run((path, method) => (path === "/api/contributions" && method === "POST"
      ? reply({ success: false, error: "DUPLICATE", message: "Something with the same title is already waiting or published in this sector.", fieldErrors: { title: "This title is already used in this sector." } }, 409) : undefined));
    fillValid();
    await submit();
    expect(messageOf(field("title"))).toBe("⚠ This title is already used in this sector.");
    expect(items()).toEqual(["Feature title – This title is already used in this sector."]);
    expect(document.activeElement).toBe(field("title"));
    expect(field("title").value).toBe("Weekend robotics club");

    await run((path, method) => (path === "/api/contributions" && method === "POST" ? reply({ success: false, error: "RATE_LIMITED", message: "Slow down" }, 429) : undefined));
    fillValid();
    await submit();
    expect(items()).toEqual(["Sending – Lots of people are sending contributions right now. Please try again in a minute."]);
    expect(q(".actions .rv-err-msg")!.textContent).toBe("⚠ Lots of people are sending contributions right now. Please try again in a minute.");
  });
});

describe("the header re-raise's review (form 0.1.20)", () => {
  it("the app's answer about a photo's description is shown at THAT photo (they are uploaded one by one), not at photo 1", async () => {
    let uploads = 0;
    await run((path, method) => {
      if (path === "/api/contributions" && method === "POST") return reply({ success: true, id: 41, status: "draft" }, 201);
      if (path === "/api/contributions/41/photos" && method === "POST") {
        return ++uploads === 1 ? reply({ success: true, id: 901 }, 201)
          : reply({ success: false, error: "VALIDATION_FAILED", message: "Please check the highlighted fields.", fieldErrors: { alt: "Describe the photo in plain words." } }, 400);
      }
      return undefined;
    });
    fillValid();
    await choosePhoto(PNG, "one.png");
    await choosePhoto(PNG, "two.png");
    const alts = Array.from(document.querySelectorAll<HTMLInputElement>("#photos input[name=photoAlt]"));
    expect(alts).toHaveLength(2);
    type(alts[0], "The robot arm in the lab");
    type(alts[1], "The second robot");
    await submit();
    expect(uploads).toBe(2);
    expect(alts[1].getAttribute("aria-invalid")).toBe("true");
    expect(messageOf(alts[1])).toBe("⚠ Describe the photo in plain words.");
    expect(alts[0].hasAttribute("aria-invalid")).toBe(false);
  });

  it("a Sectors problem is also read out on the Sectors button, which gets the focus (aria-describedby); aria-invalid stays on the list's search box", async () => {
    await run();
    chooseType("problem"); type(field("title"), "Weekend robotics club"); type(field("description"), "A free weekend club where students build simple robots."); chooseCategory();
    await submit();
    const toggle = q("#sector-toggle"), search = q("#sector-search");
    expect(items()).toEqual(["Sectors – This field is not completed yet"]);
    expect(document.activeElement).toBe(toggle);
    expect(messageOf(toggle)).toBe("⚠ This field is not completed yet");
    expect(toggle.getAttribute("aria-describedby")!.split(" ")[0]).toBe("sector-hint"); // its own hint stays
    expect(toggle.hasAttribute("aria-invalid")).toBe(false); // not valid on a button
    expect(search.getAttribute("aria-invalid")).toBe("true");
    chooseSector();
    expect(toggle.getAttribute("aria-describedby")).toBe("sector-hint"); // the message is gone, the hint stays
    expect(search.hasAttribute("aria-invalid")).toBe(false);
  });
});
