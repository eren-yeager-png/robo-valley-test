// RoboValley Site Theme (frontend/wordpress/plugins/robovalley-site-theme): the rules the plugin must keep.
// Light = the site as it is (nothing but the switch matches light); dark = html[data-rv-theme="dark"] only; colours only; no
// !important; website only (never wp-admin, never the Elementor preview); nothing stored (no option, no cookie); WCAG AA.
import { readFileSync } from "node:fs";
import { join } from "node:path";
import { describe, expect, it } from "vitest";

const DIR = join(process.cwd(), "frontend/wordpress/plugins/robovalley-site-theme");
const php = readFileSync(join(DIR, "robovalley-site-theme.php"), "utf8");
const css = readFileSync(join(DIR, "assets/site-theme.css"), "utf8");
const js = readFileSync(join(DIR, "assets/site-theme.js"), "utf8");
const uninstall = readFileSync(join(DIR, "uninstall.php"), "utf8");
const readme = readFileSync(join(DIR, "README.txt"), "utf8");

const DARK = 'html[data-rv-theme="dark"]';
const stripComments = (s: string) => s.replace(/\/\*[\s\S]*?\*\//g, "");

/** Every rule as { selector, declarations, media }, @media blocks unwrapped. */
function rules(source: string) {
  const out: { selector: string; decls: string[]; media: string }[] = [];
  const text = stripComments(source);
  let i = 0;
  const walk = (end: number, media: string) => {
    while (i < end) {
      const open = text.indexOf("{", i);
      if (open < 0 || open >= end) return;
      const head = text.slice(i, open).trim();
      if (head.startsWith("@media")) {
        let depth = 1, j = open + 1;
        while (depth && j < text.length) { if (text[j] === "{") depth++; else if (text[j] === "}") depth--; j++; }
        i = open + 1;
        walk(j - 1, head);
        i = j;
        continue;
      }
      const close = text.indexOf("}", open);
      out.push({ selector: head.replace(/\s+/g, " "), decls: text.slice(open + 1, close).split(";").map((d) => d.trim()).filter(Boolean), media });
      i = close + 1;
    }
  };
  walk(text.length, "");
  return out;
}

function luminance(hex: string) {
  const h = hex.replace("#", "");
  const full = h.length === 3 ? h.split("").map((c) => c + c).join("") : h;
  const [r, g, b] = [0, 2, 4].map((k) => parseInt(full.slice(k, k + 2), 16) / 255).map((c) => (c <= 0.03928 ? c / 12.92 : ((c + 0.055) / 1.055) ** 2.4));
  return 0.2126 * r + 0.7152 * g + 0.0722 * b;
}
const contrast = (a: string, b: string) => {
  const [x, y] = [luminance(a), luminance(b)].sort((p, q) => q - p);
  return (x + 0.05) / (y + 0.05);
};

describe("site theme plugin: scope", () => {
  const all = rules(css);
  // the switch's own rules: its look, its dark look, and its phone position (html:has(<cookie notice | story card>) ... .rv-theme-switch)
  const PLACE = /^html(:has\((\.surecookie-public-banner|#rv-animation-card\.rv-animation-show)\))+( body\.robovalley-landing-page)? \.rv-theme-switch$/;
  const isSwitch = (sel: string) => sel.split(",").every((s) => s.trim().startsWith(".rv-theme-switch") || s.includes(`${DARK} .rv-theme-switch`) || PLACE.test(s.trim()));

  it("has no !important anywhere", () => {
    expect(stripComments(css)).not.toMatch(/!important/i);
  });

  it("every rule is the switch's own or starts with the dark attribute (light has no rules)", () => {
    for (const r of all) {
      if (isSwitch(r.selector)) continue;
      for (const part of r.selector.split(/,(?![^(]*\))/)) {
        expect(part.trim().startsWith(DARK) || part.trim().startsWith(`:where(${DARK})`), part).toBe(true);
      }
    }
  });

  it("dark rules change colours only (no size, spacing, layout, display or behaviour)", () => {
    const colourOnly = /^(--[\w-]+|color|background|background-color|border-(top-|right-|bottom-|left-)?color|outline-color|box-shadow|fill|stroke)$/;
    for (const r of all.filter((x) => !isSwitch(x.selector))) {
      for (const d of r.decls) {
        const prop = d.split(":")[0].trim();
        // color-scheme only for the Contribution plugin's own radios and check boxes (never page-wide, never text fields)
        const nativeChoice = prop === "color-scheme" && /^html\[data-rv-theme="dark"\] :is\(\.rv-c2, \.rv-rt\) input:is\(\[type="radio"\], \[type="checkbox"\]\)$/.test(r.selector);
        expect(colourOnly.test(prop) || nativeChoice, `${r.selector} { ${d} }`).toBe(true);
        if (prop === "background") expect(d, r.selector).toMatch(/^background:\s*(#[0-9a-f]{3,8}|var\([^)]*\)|rgba?\([^)]*\))$/i);
      }
    }
  });

  it("the only @media blocks are print and the switch's phone position (narrower than 768px): switch only, position only", () => {
    for (const r of all.filter((x) => x.media)) {
      if (r.media === "@media print") { expect(r.selector).toBe(".rv-theme-switch"); continue; }
      const w = r.media.match(/^@media \(width < (\d+)px\)( and \(height < (\d+)px\))?$/);
      expect(w, r.media).not.toBeNull();
      expect(Number(w![1]), r.media).toBeLessThanOrEqual(768); // 768px and up: never touched
      expect(r.selector === ".rv-theme-switch" || PLACE.test(r.selector), r.selector).toBe(true);
      for (const d of r.decls) expect(d, r.selector).toMatch(/^(bottom: (max\(64px, calc\(env\(safe-area-inset-bottom\) \+ 12px\)\)|\d+px)|visibility: hidden)$/);
    }
  });

  it("phones: the switch clears the copyright line, and sits 8px or more above the cookie notice and the story card", () => {
    // Measured (headless Edge, the real SureCookie 1.6.1 box and story card): [width range, box height]; the box's bottom edge
    // is 20px (notice) / 73px (card) above the screen's bottom edge. A width between two measured ones takes the taller box.
    const notice: [number, number, number][] = [[320, 345, 335.2], [346, 629, 312.8], [630, 767, 290.4]];
    const card: [number, number, number][] = [[320, 320, 197], [321, 327, 177.7], [328, 380, 173.9], [381, 560, 155.2]];
    const ph = rules(css).filter((r) => r.media.startsWith("@media (width <") && !r.media.includes("height"));
    const offset = (w: number, test: (sel: string) => boolean) => {
      let v = 0; // the rule that applies at width w: the last one in the file whose "width < N" includes w
      for (const r of ph) if (w < Number(r.media.match(/width < (\d+)px/)![1]) && test(r.selector)) { const d = r.decls.find((x) => /^bottom: \d+px$/.test(x)); if (d) v = Number(d.match(/(\d+)px/)![1]); }
      return v;
    };
    const onlyNotice = (s: string) => s === "html:has(.surecookie-public-banner) .rv-theme-switch";
    const onlyCard = (s: string) => s === "html:has(#rv-animation-card.rv-animation-show) .rv-theme-switch";
    for (const [a, b, h] of notice) for (const w of [a, b]) expect(offset(w, onlyNotice) - (20 + h), `notice at ${w}px`).toBeGreaterThanOrEqual(8);
    for (const [a, b, h] of card) for (const w of [a, b]) expect(offset(w, onlyCard) - (73 + h), `card at ${w}px`).toBeGreaterThanOrEqual(8);
    expect(offset(561, onlyCard), "from 561px the card sits on the right, clear of the switch").toBe(0);
    // default: the switch's lower edge 64px above the bottom edge; the copyright line's top is 55px above it -> a 9px gap
    expect(css).toContain("bottom: max(64px, calc(env(safe-area-inset-bottom) + 12px));");
    const hide = rules(css).filter((r) => r.decls.includes("visibility: hidden")).map((r) => `${r.media} ${r.selector}`);
    expect(hide).toContain("@media (width < 561px) html:has(.surecookie-public-banner):has(#rv-animation-card.rv-animation-show) .rv-theme-switch");
  });

  it("re-points the site's own variables: Astra 0-8, Elementor's copies, --rh, --rvp, the Contribute form, --rvc, --rv-animation, --rvv", () => {
    for (let n = 0; n <= 8; n++) {
      expect(css).toContain(`--ast-global-color-${n}:`);
      expect(css).toContain(`--e-global-color-astglobalcolor${n}:`);
    }
    for (const v of ["--rh-fg", "--rh-brand", "--rvp-fg", "--rvp-brand", "--rvc-ink", "--rvc-brand", "--rv-animation-fg", "--rvv-text", "--rv-err"]) expect(css).toContain(v + ":");
  });

  it("treats Astra colours 3 and 7 by their live role: 3 is body text (turns light), 7 is the near-black alternate background (stays near-black)", () => {
    const block = all.find((r) => r.selector === `${DARK} #content, ${DARK} #colophon`)!;
    const val = (p: string) => block.decls.find((d) => d.startsWith(p + ":"))!.split(":")[1].trim();
    expect(luminance(val("--ast-global-color-3"))).toBeGreaterThan(0.6);
    expect(luminance(val("--ast-global-color-7"))).toBeLessThan(0.01);
    expect(luminance(val("--ast-global-color-5"))).toBeLessThan(0.02);
  });

  it("sets the Sign In colour variables (PR #115) and never its size, padding or margins", () => {
    for (const v of ["--rv-signin-color", "--rv-signin-bg", "--rv-signin-border", "--rv-signin-hover-color", "--rv-signin-hover-bg"]) expect(css).toContain(v + ":");
    expect(stripComments(css)).not.toMatch(/rv-signin[^{]*\{[^}]*(padding|margin|width|height|font-size)/);
  });

  it("keeps the header and the RV Sector Bar as they are (no rule restyles them)", () => {
    expect(stripComments(css)).not.toMatch(/#masthead|\.ast-primary-header-bar|\.rv-sector-bar|\.rv-hm-|\.rv-header-menu|\.rv-contribute-btn/);
  });
});

describe("site theme plugin: contrast (WCAG AA 4.5:1)", () => {
  const pairs: [string, string, string][] = [
    ["body text on the page", "#e7efeb", "#0f1a17"],
    ["headings on the page", "#f1f6f3", "#0f1a17"],
    ["secondary text on the page", "#a7bab2", "#0f1a17"],
    ["body text on a card", "#e7efeb", "#15231f"],
    ["secondary text on a card", "#a7bab2", "#15231f"],
    ["secondary text on a tint", "#a7bab2", "#1b2e27"],
    ["links on the page (Astra 0)", "#7fd14a", "#0f1a17"],
    ["link hover on the page (Astra 1)", "#9be06c", "#0f1a17"],
    ["brand text on a card", "#6cc9a3", "#15231f"],
    ["brand text on a tint", "#6cc9a3", "#1b2e27"],
    ["white on a filled brand button", "#ffffff", "#17694f"],
    ["field errors on a card", "#ff9a8f", "#15231f"],
    ["switch text, dark", "#e7efeb", "#15231f"],
    ["switch text, light", "#15302a", "#ffffff"],
  ];
  it.each(pairs)("%s", (_name, fg, bg) => {
    expect(css.toLowerCase()).toContain(fg);
    expect(contrast(fg, bg)).toBeGreaterThanOrEqual(4.5);
  });

  it("the switch's pressed button (white on #17694f) passes too", () => {
    expect(contrast("#ffffff", "#17694f")).toBeGreaterThanOrEqual(4.5);
  });

  it("the switch buttons are at least 44px", () => {
    const btn = rules(css).find((r) => r.selector === ".rv-theme-switch .rv-theme-switch__btn")!;
    expect(btn.decls).toContain("min-width: 44px");
    expect(btn.decls).toContain("min-height: 44px");
  });
});

describe("site theme plugin: website only, nothing stored", () => {
  it("prints the early script first in <head> with the LiteSpeed / Cloudflare opt-outs", () => {
    expect(php).toMatch(/add_action\(\s*'wp_head',\s*'rv_site_theme_early_script',\s*-1000\s*\)/);
    for (const a of ["'data-no-optimize' => '1'", "'data-no-defer'    => '1'", "'data-cfasync'     => 'false'"]) expect(php).toContain(a);
    expect(php).toContain('localStorage.getItem("rv-theme")');
    expect(php).toContain("prefers-color-scheme: dark");
  });

  it("is off in wp-admin, AJAX, cron, REST, feeds, embeds, the Customizer preview and the Elementor preview", () => {
    for (const s of ["is_admin()", "wp_doing_ajax()", "wp_doing_cron()", "REST_REQUEST", "is_feed()", "is_embed()", "is_customize_preview()", "$_GET['elementor-preview']", "is_preview_mode()"]) expect(php).toContain(s);
    expect(php).not.toMatch(/admin_enqueue_scripts|admin_head|login_enqueue_scripts|login_head|elementor\/editor/);
  });

  it("stores nothing: no option, meta, transient or cookie, and the script never talks to the server", () => {
    expect(php).not.toMatch(/add_option|update_option|update_post_meta|update_user_meta|set_transient|setcookie|\$_COOKIE/);
    expect(js).not.toMatch(/document\.cookie|fetch\(|XMLHttpRequest|sendBeacon/);
    expect(js).toContain('var KEY = "rv-theme"');
    expect(uninstall).toContain("WP_UNINSTALL_PLUGIN");
    expect(uninstall).not.toMatch(/delete_option|DROP TABLE|\$wpdb/);
  });

  it("the version is the same everywhere", () => {
    const v = php.match(/\* Version: ([\d.]+)/)![1];
    expect(php).toContain(`const RV_SITE_THEME_VERSION = '${v}'`);
    expect(css).toContain(`RoboValley Site Theme ${v}`);
    expect(readme).toContain(`RoboValley Site Theme ${v}`);
  });

  it("the README covers install, the LiteSpeed exclusions, turning it off and what stays light", () => {
    for (const s of ["INSTALL", "LITESPEED CACHE", "JS Deferred / Delayed Excludes", "UCSS Selector Allowlist", "TURN IT OFF", "WHAT STAYS LIGHT"]) expect(readme).toContain(s);
  });
});
