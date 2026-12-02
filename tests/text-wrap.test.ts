// @vitest-environment jsdom
// Long text stays inside its box (the owner's text-wrapping rules of 02-12-2026): the ONE set of rules (public/cw/text-wrap.css), where it
// is loaded, that it is namespaced and never uses word-break: break-all, and that the places where a long file name, link or word shows
// are covered. jsdom does not lay out CSS: the sizes themselves are measured in a real browser at 360, 768 and 1280 px by
// tools/contribution-e2e/text-wrap.mjs (see the pull request).
import { existsSync, readdirSync, readFileSync, statSync } from "node:fs";
import { join } from "node:path";
import { describe, expect, it } from "vitest";
import { LIMITS } from "../public/cw/js/lists.js";
import { OUT, textWrapCss } from "../scripts/build-contribution-workflow.mjs";
import { LONG_DESCRIPTION, LONG_EMAIL, LONG_FILE, LONG_NAME, LONG_REMARK, LONG_TITLE, LONG_URL, LONG_WORD } from "../tools/contribution-e2e/lib/long-text.mjs";

const read = (f: string) => readFileSync(f, "utf8").replace(/\r\n/g, "\n");
const walk = (d: string): string[] => (existsSync(d) ? readdirSync(d).flatMap((f) => { const p = join(d, f); return statSync(p).isDirectory() ? walk(p) : [p]; }) : []);
const CSS = read("public/cw/text-wrap.css");
const ROOTS = [".rv", ".rv-app", ".rv-cw-root", ".rv-c2", ".rv-sector-headrow", ".rv-fields-root", ".rv-sector-card", ".rv-header-menu"];
const FORM = "frontend/wordpress/plugins/rv-contribution-v2/", IN = "frontend/wordpress/plugins/robovalley-contribution/rv-contribution-v2/";
const noComments = (s: string) => s.replace(/\/\*[\s\S]*?\*\//g, "");
/** The rules of a stylesheet without nesting: [selector list, declarations]. */
const rules = (css: string) => noComments(css).split("}").map((r) => r.split("{")).filter((p) => p.length === 2 && p[0].trim())
  .map(([s, d]) => [s.trim().replace(/\s+/g, " "), d.trim().replace(/\s+/g, " ")] as const);
/** A selector list split at its top-level commas (the commas inside :where(...) stay). */
const selectors = (list: string) => {
  const out: string[] = [];
  let depth = 0, cur = "";
  for (const ch of list) {
    if (ch === "(") depth++;
    if (ch === ")") depth--;
    if (ch === "," && depth === 0) { out.push(cur.trim()); cur = ""; } else cur += ch;
  }
  return cur.trim() ? [...out, cur.trim()] : out;
};
/** The declarations of the rule whose selector list contains `part`. */
const decl = (part: string) => rules(CSS).filter(([s]) => s.includes(part)).map(([, d]) => d).join(" ");

describe("the ONE set of text-wrapping rules (public/cw/text-wrap.css)", () => {
  it("is loaded on every page of the app (the root layout) and shipped byte for byte with the plugin", () => {
    expect(read("src/app/layout.tsx")).toContain('import "../../public/cw/text-wrap.css";');
    expect(textWrapCss()).toBe(CSS);
    for (const f of [FORM + "assets/rv-text-wrap.css", IN + "assets/rv-text-wrap.css"]) expect(read(f), f).toBe(CSS);
    expect(read(OUT.pluginCss).endsWith(CSS)).toBe(true); // the website's contribution screens: the workflow stylesheet ends with it
  });
  it("the Contribute form on the website loads it first, so the form's own rules come after it", () => {
    for (const php of [read(FORM + "rv-contribution-v2.php"), read(IN + "rv-contribution-v2.php")]) {
      expect(php).toContain("wp_enqueue_style( 'rv-text-wrap', plugins_url( 'assets/rv-text-wrap.css', __FILE__ ), array(), RV_C2_VERSION );");
      expect(php).toContain("wp_enqueue_style( 'rv-field-errors', plugins_url( 'assets/rv-field-errors.css', __FILE__ ), array( 'rv-text-wrap' ), RV_C2_VERSION );");
      expect(php.indexOf("'rv-text-wrap', plugins_url")).toBeLessThan(php.indexOf("'rv-contribution-v2', plugins_url"));
    }
  });
  it("is namespaced: every rule sits inside RoboValley's own boxes, in :where() (no specificity, so a component's own rule wins)", () => {
    const all = rules(CSS);
    expect(all.length).toBeGreaterThan(5);
    for (const [list] of all) {
      for (const sel of selectors(list)) {
        const m = /^:where\(([^)]*)\)/.exec(sel);
        expect(m, sel).not.toBeNull();
        for (const root of m![1].split(",").map((x) => x.trim())) expect(ROOTS, `${root} in ${sel}`).toContain(root);
        expect(sel.replace(/^:where\([^)]*\)/, "").trim().replace(/^:where\([\s\S]*\)$/, ""), sel).toBe(""); // and nothing outside :where()
      }
    }
  });
  it("has the rules the owner asked for: text wraps (overflow-wrap: anywhere; break-word in tables), flex and grid children may shrink, fields stay inside, wide content scrolls inside its box", () => {
    expect(decl(":where(.rv, .rv-app, .rv-cw-root, .rv-c2, .rv-sector-headrow, .rv-fields-root, .rv-sector-card, .rv-header-menu)")).toContain("overflow-wrap: anywhere;");
    expect(decl(":where(table)")).toContain("overflow-wrap: break-word;"); // tables keep their columns; a wide table scrolls inside its box
    expect(decl("fieldset.reference > legend")).toContain("overflow-wrap: anywhere;"); // a photo's file name in the form's photo row
    expect(decl("figcaption, blockquote, summary")).toContain("min-width: 0;"); // a title or a chip in a flex row may shrink, so its long word wraps
    expect(decl('a[href^="http"]')).toContain("overflow-wrap: anywhere;");
    expect(decl("select, textarea")).toMatch(/max-width: 100%; min-width: 0;/);
    expect(decl(":where(textarea)")).toContain("overflow-wrap: break-word;");
    expect(decl(":where(fieldset)")).toContain("min-width: 0;");
    expect(decl(":where(img, video, canvas, iframe)")).toContain("max-width: 100%;");
    expect(decl(":where(pre)")).toContain("overflow-x: auto;");
  });
  it("word-break: break-all is used nowhere in our code (it breaks every word, not only the ones that do not fit)", () => {
    const files = [...walk("src/app"), ...walk("public/cw"), "public/rv-header-menu.css", "public/rv-header-menu.js",
      ...walk("frontend/wordpress/plugins/robovalley-contribution"), ...walk(FORM)].filter((f) => /\.(css|js|mjs|ts|tsx|php|html)$/.test(f));
    expect(files.length).toBeGreaterThan(50);
    const found = files.filter((f) => /word-break\s*:\s*break-all/i.test(noComments(read(f))));
    expect(found).toEqual([]);
  });
});

describe("the long texts of the checks (tools/contribution-e2e/lib/long-text.mjs)", () => {
  it("fit the app's own limits, so the app and the forms accept them", () => {
    expect(LONG_TITLE.length).toBeLessThanOrEqual(LIMITS.title);
    expect(LONG_DESCRIPTION.length).toBeLessThanOrEqual(LIMITS.description);
    expect(LONG_REMARK.length).toBeLessThanOrEqual(LIMITS.remark);
    expect(LONG_URL.length).toBeLessThanOrEqual(LIMITS.url);
    expect(LONG_FILE.length).toBeLessThanOrEqual(LIMITS.fileName);
  });
  it("have no place where a line may break on its own (no space, no hyphen), so only the wrapping rules can keep them inside", () => {
    for (const s of [LONG_WORD, LONG_FILE, LONG_URL, LONG_EMAIL]) {
      expect(s, s).not.toMatch(/[\s-]/);
      expect(s.length, s).toBeGreaterThanOrEqual(80);
    }
    expect(LONG_NAME).toMatch(/^[A-Z][a-z]+( [A-Z][a-z]+){6,}$/); // ordinary words: it must wrap at the spaces, never inside a word
    expect(LONG_DESCRIPTION).toContain(LONG_WORD);
  });
});

describe("where a long file name, link or word shows", () => {
  it("the website's Contribute form: a photo's file name is its row's legend, inside the form's own box, and may break anywhere", () => {
    document.body.innerHTML = read(FORM + "assets/rv-contribution-v2.html");
    const tpl = document.getElementById("photo-template") as HTMLTemplateElement;
    const row = tpl.content.firstElementChild!.cloneNode(true) as HTMLElement;
    document.getElementById("photos")!.appendChild(row);
    const legend = row.querySelector("legend")!;
    legend.textContent = "Photo 1 · " + LONG_FILE;
    expect(legend.closest(".rv-c2")).not.toBeNull();
    expect(legend.matches("fieldset.reference > legend")).toBe(true);
    expect(row.querySelector("input")!.closest(".rv-c2")).not.toBeNull(); // its description field: never wider than its box
  });
  it("a contribution card's links break anywhere instead of with break-all (the app and the website use the same card)", () => {
    const card = read("public/cw/js/card.js");
    expect(card).toContain('style="color:#1d4ed8;overflow-wrap:anywhere"');
    expect(read(OUT.pluginJs)).toContain('style="color:#1d4ed8;overflow-wrap:anywhere"');
  });
  it("Moderation and the review screens: a long link breaks anywhere", () => {
    expect(read("src/app/(reviewer)/admin/moderation/moderation.css")).toContain(".rv .adm .mod-cat a{overflow-wrap:anywhere}");
    expect(read("src/app/_cw/cw-portal.css")).toContain(".rv .adm .cw-links a, .rv .adm .cw-ref a { color: var(--brand); overflow-wrap: anywhere; }");
  });
});

describe("the browser check at 360, 768 and 1280 px (tools/contribution-e2e/text-wrap.mjs)", () => {
  const TOOL = read("tools/contribution-e2e/text-wrap.mjs");
  it("measures every page at the three widths, with the long texts in the data and in the forms", () => {
    expect(TOOL).toContain("const WIDTHS = [[360, 800], [768, 1024], [1280, 900]];");
    expect(TOOL).toContain('from "./lib/long-text.mjs"');
    for (const what of ["hscroll", "outside", "broken", "covers"]) expect(TOOL).toContain(what);
    // the app's pages in every role (the Student Dashboard's sections, the admin's lists), then the website's
    for (const page of ['"/projects", "/portfolio", "/clubs", "/competitions"', '"upload-history"', '"users"', '"/my-contributions"', '"approvals"',
      '"/contribute-now/?sector=education"', '"/community-ideas/"', '"/robots-by-sector/agriculture-dairy/"', '"/robovalley-directory/agri-dairy/"'])
      expect(TOOL, page).toContain(page);
  });
  it("runs only against this computer (the safety gate) and never signs anyone in on a live site", () => {
    expect(TOOL).toContain("assertLocal(APP);");
    expect(TOOL).toContain("assertLocal(WP);");
    expect(TOOL).toContain("startBrowser({ appGate: APP })");
  });
});
