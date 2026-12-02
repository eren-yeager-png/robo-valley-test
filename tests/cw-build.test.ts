// Contribution workflow: the generated files (plugin script, plugin stylesheet, standalone demo) are exactly what
// scripts/build-contribution-workflow.mjs builds from the source files, the demo needs nothing from outside, and this feature uses
// only HTML, CSS and plain JavaScript (acceptance 17: no Tailwind, no jQuery, no Bootstrap, no framework in its files).
import { existsSync, readdirSync, readFileSync, statSync } from "node:fs";
import { join } from "node:path";
import { describe, expect, it } from "vitest";
import { builtInFormPhp, C2_ASSETS, C2_ERRORS, C2_WRAP, fieldErrorsScript, OUT, outputs, PARITY, toModule } from "../scripts/build-contribution-workflow.mjs";

const read = (f: string) => readFileSync(f, "utf8").replace(/\r\n/g, "\n");
const walk = (d: string): string[] => (existsSync(d) ? readdirSync(d).flatMap((f) => { const p = join(d, f); return statSync(p).isDirectory() ? walk(p) : [p]; }) : []);
const FEATURE_FILES = [...walk("public/cw"), ...walk("frontend/wordpress/plugins/robovalley-contribution"), ...walk("src/app/_cw")].filter((f) => /\.(js|css|php|html|tsx)$/.test(f));

describe("generated files", () => {
  it("are exactly what the build script produces from the sources (run it after changing public/cw)", () => {
    for (const [file, content] of Object.entries(outputs())) expect(read(file), `${file} is out of date: node scripts/build-contribution-workflow.mjs`).toBe(content);
  });
  it("the plugin script is one plain script: no import or export left, and it parses", () => {
    const js = read(OUT.pluginJs);
    expect(js).not.toMatch(/^\s*(import|export)\s/m);
    expect(() => new Function(js)).not.toThrow();
    expect(js).toContain('__def("form.js"');
  });
  it("the bundler refuses an import or export form it does not understand", () => {
    expect(() => toModule("x.js", 'export default function () {}')).toThrow(/does not handle/);
    expect(() => toModule("x.js", 'import x from "./y.js";')).toThrow(/does not handle/);
  });
});

describe("the Contribute form built into robovalley-contribution (1.7.0: ONE plugin, ONE ZIP)", () => {
  const SRC = "frontend/wordpress/plugins/rv-contribution-v2/", PLUG = "frontend/wordpress/plugins/robovalley-contribution/", IN = PLUG + "rv-contribution-v2/";
  it("its assets are the source's, byte for byte", () => {
    for (const f of [...C2_ASSETS, ...C2_ERRORS, ...C2_WRAP]) expect(readFileSync(IN + "assets/" + f).equals(readFileSync(SRC + "assets/" + f)), f).toBe(true);
    expect(readdirSync(IN + "assets").sort()).toEqual([...C2_ASSETS, ...C2_ERRORS, ...C2_WRAP].sort()); // and nothing else
    // the ONE error display of every Contribute form (public/cw/js/field-errors.js + public/cw/field-errors.css), for this form too
    expect(read(SRC + "assets/rv-field-errors.js")).toBe(fieldErrorsScript());
    expect(read(SRC + "assets/rv-field-errors.js")).toContain('window.RVFieldErrors = __req("field-errors.js");');
    expect(read(SRC + "assets/rv-field-errors.css")).toBe(read("public/cw/field-errors.css"));
  });
  it("its PHP is the source's, function for function: only the plugin header is left out and the version is the plugin's", () => {
    const src = read(SRC + "rv-contribution-v2.php"), built = read(IN + "rv-contribution-v2.php");
    const body = (t: string) => t.split("\n").filter((l) => !/^ \* (Plugin Name|Description|Version|Requires PHP|Author): |^ \* (THE CONTRIBUTE FORM, built into|Made by scripts\/build|robovalley-contribution\.php loads it)/.test(l)).filter((l) => !/^const RV_C2_VERSION = /.test(l));
    expect(body(built)).toEqual(body(src));
    expect(built).toMatch(/^const RV_C2_VERSION = RV_CONTRIB_VERSION; /m);
  });
  it("WordPress finds ONE plugin: only robovalley-contribution.php has a plugin header; the built-in copy has none and sits one folder down", () => {
    for (const f of readdirSync(PLUG).filter((x) => x.endsWith(".php"))) expect(/^\s*\*\s*Plugin Name:/m.test(read(PLUG + f)), f).toBe(f === "robovalley-contribution.php");
    expect(read(IN + "rv-contribution-v2.php")).not.toMatch(/^\s*\*\s*(Plugin Name|Version|Description|Author|Requires PHP):/m);
  });
  it("the copy is refused when the source no longer has the expected header or version line (it would otherwise be copied wrongly)", () => {
    expect(() => builtInFormPhp("<?php\n/**\n */\nconst RV_C2_VERSION = '9.9.9';\n")).toThrow(/plugin header/);
    expect(() => builtInFormPhp(read(SRC + "rv-contribution-v2.php").replace(/^const RV_C2_VERSION = .*$/m, ""))).toThrow(/RV_C2_VERSION/);
  });
});

describe("the standalone demo (docs/reference/contribution_demo.html)", () => {
  const html = read(OUT.demo);
  it("opens by double-click: no linked file, stylesheet, font or script from anywhere", () => {
    expect(html).not.toMatch(/<(script|img|iframe|link)[^>]*\s(src|href)="(?!data:|#)/i);
    expect(html).not.toMatch(/@import|url\((?!data:)/);
    expect(html).toContain("new api.MockAdapter(");
  });
  it("lists the parity checklist and the plugin version, and is built from the same files production uses", () => {
    for (const p of PARITY) expect(html).toContain(`[x] ${p.replace(/--/g, "-")}`);
    expect(html).toMatch(/Plugin v\d+\.\d+\.\d+/);
    expect(html).toContain(read("public/cw/contribution-workflow.css"));
  });
  it("holds made-up people only", () => {
    const emails: string[] = html.match(/[\w.+-]+@[\w-]+\.[a-z]{2,}/gi) ?? [];
    expect(emails.every((e) => e.endsWith("example.com"))).toBe(true);
    expect(html).not.toMatch(/neon\.tech|postgres(ql)?:\/\//i);
  });
});

describe("only HTML, CSS and plain JavaScript in this feature's files (acceptance 17)", () => {
  it("no Tailwind, jQuery or Bootstrap, and no front-end framework", () => {
    expect(FEATURE_FILES.length).toBeGreaterThan(5);
    for (const f of FEATURE_FILES) {
      const t = read(f).replace(/\/\*[\s\S]*?\*\//g, "").replace(/^\s*(\/\/|\*).*$/gm, ""); // code only (comments may say "no Bootstrap")
      expect(t, f).not.toMatch(/tailwind|jquery|bootstrap/i);
      if (/\.(js|css|php|html)$/.test(f)) expect(t, f).not.toMatch(/from ["'](react|vue|@angular|preact|svelte)/);
      expect(t, f).not.toMatch(/class="[^"]*\b(px|py|mx|my|bg|text)-(\d|blue|red|gray|sm|lg|xl)/); // Tailwind-style utility classes
    }
    expect(readdirSync(".").some((f) => /^tailwind\.config/.test(f))).toBe(false);
  });
  it("the plugin's stylesheet = the source stylesheet + the portal's sector grid, every grid rule scoped under .rv-app too (plugin 1.6.0) + the shared error display (1.10.0) + the shared text-wrapping rules (1.10.2)", () => {
    const full = read(OUT.pluginCss), src = read("public/cw/contribution-workflow.css"), wrap = "\n" + read("public/cw/text-wrap.css");
    expect(full.endsWith(wrap)).toBe(true); // namespaced on their own (tests/text-wrap.test.ts)
    const out = full.slice(0, full.length - wrap.length), errors = "\n" + read("public/cw/field-errors.css");
    expect(out.startsWith(src)).toBe(true);
    expect(out.endsWith(errors)).toBe(true);
    for (const sel of errors.replace(/\/\*[\s\S]*?\*\//g, "").replace(/@(media|supports)[^{]+\{/g, "").split("}").map((b) => b.split("{")[0].trim()).filter(Boolean)) {
      for (const one of sel.split(",")) expect(one.trim(), sel).toMatch(/^form\.rv-err-scope\b/); // it cannot restyle the theme either
    }
    const grid = out.slice(src.length, out.length - errors.length).replace(/\/\*[\s\S]*?\*\//g, "");
    const selectors = grid.replace(/@media[^{]+\{/g, "").split("}").map((b) => b.split("{")[0].trim()).filter(Boolean);
    expect(selectors.length).toBeGreaterThan(20);
    for (const s of selectors) for (const one of s.split(",")) expect(one.trim(), s).toMatch(/^\.rv-app\b/);
    expect(grid).not.toContain("!important");
    expect(grid).toContain(".rv-app .rv-sg-card");
  });
  it("every rule of the WordPress stylesheet is scoped under .rv-app (it cannot restyle the theme), and none uses !important", () => {
    const css = read("public/cw/contribution-workflow.css").replace(/\/\*[\s\S]*?\*\//g, "");
    const selectors = css.replace(/@media[^{]+\{/g, "").split("}").map((b) => b.split("{")[0].trim()).filter(Boolean);
    for (const s of selectors) for (const one of s.split(",")) expect(one.trim(), s).toMatch(/^\.rv-app\b/);
    expect(css).not.toContain("!important");
  });
});
