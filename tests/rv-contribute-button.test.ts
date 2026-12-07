import { readFileSync } from "node:fs";
import { describe, expect, it } from "vitest";

const php = readFileSync("wp-content-mu-plugins/rv-contribute-button.php", "utf8");
const ref = readFileSync("reference/unpacked/sector-agriculture-dairy.html", "utf8");
const sample = readFileSync("frontend/tests/rv-contribute-button/rv-sector-bar.sample.html", "utf8");
const rule = (src: string, sel: string) => src.match(new RegExp("\\" + sel.replace(/[()]/g, "\\$&") + "\\{[^}]*\\}"))?.[0];
const norm = (s: string) => s.replace(/#FFFFFF/gi, "#fff").replace(/text-decoration:none;/, "").replace("margin-right:-24px", "margin-right:0");

describe("Contribution button mu-plugin", () => {
  it("uses the reference button CSS (base, hover, active, focus, svg); only margin-right differs (0, not the mock's -24px)", () => {
    for (const sel of [".rv-contribute-btn", ".rv-contribute-btn:hover", ".rv-contribute-btn:active", ".rv-contribute-btn:focus-visible", ".rv-contribute-btn svg"]) {
      const want = rule(ref, sel);
      expect(want, sel).toBeTruthy();
      expect(norm(php)).toContain(norm(want!));
    }
    expect(php).not.toContain("margin-right:-24px;border-radius");
  });
  it("matches the reference markup: label, aria-label, 18px plus icon", () => {
    expect(php).toContain('aria-label="Contribute to RoboValley"');
    expect(php).toContain('width="18" height="18" viewBox="0 0 24 24"');
    expect(php).toContain('<path d="M12 5v14M5 12h14">');
    expect(php).toContain("Contribution</a>");
  });
  it("has the phone rule (44px) and reduced motion", () => {
    expect(php).toContain("@media (max-width:720px){.rv-contribute-btn{min-height:44px}");
    expect(php).toContain("prefers-reduced-motion:reduce");
  });
  it("hooks the real bar: only the [rv_sector_bar] shortcode, appended as the last child of the nav, outside .rv-fixed", () => {
    // the real plugin prints exactly one <nav class="rv-sector-bar" id="rv-sector-bar"> whose last child is a .rv-group, then </nav>
    expect(sample).toMatch(/^<nav class="rv-sector-bar" id="rv-sector-bar"/);
    expect(sample.match(/<\/nav>/g)?.length).toBe(1);
    expect(php).toContain("'do_shortcode_tag'");
    expect(php).toContain("'rv_sector_bar' !== $tag");
    expect(php).toContain("strripos( $output, '</nav>' )");
    expect(php).not.toContain("rv-fixed')"); // never inserted into the tab group
  });
  it("adds exactly one button per bar and no JavaScript fallback", () => {
    expect(php.match(/false !== strpos\( \$output, 'rv-contribute-btn' \)/g)?.length).toBe(1);
    expect(php).not.toContain("<script");
    expect(php).not.toContain("wp_footer");
  });
  it("keeps the shadow and the right edge visible in the real bar (overflow-x:auto): room above and below, margin 0, sticky", () => {
    expect(php).toContain(".rv-sector-bar.rv-has-contribute{padding-top:6px;padding-bottom:16px");
    expect(php).toContain("rv-sector-bar rv-has-contribute");
    expect(php).toContain("position:sticky;right:0");
    expect(php).toContain(".rv-sector-bar .rv-contribute-btn{right:8px}");
  });
  it("shows only once RV_CONTRIBUTE_PUBLIC is true and never to WordPress administrators (1.2.0), never on Contact Us, URL from RV_CONTRIBUTE_URL (default /contribute-now/)", () => {
    expect(php).toContain("$show   = $public && ! current_user_can( 'manage_options' );");
    expect(php).not.toContain("$public || current_user_can");
    expect(php).toContain(" * Version: 1.3.0"); // 1.3.0 adds only the bar-fit style (#118); 1.2.0 hid the button from administrators
    expect(php).toContain("RV_CONTRIBUTE_PUBLIC");
    expect(php).toContain("array( 'contact-us', 'contact' )");
    expect(php).toContain("RV_CONTRIBUTE_URL");
    expect(php).toContain("home_url( '/contribute-now/' )");
  });
  // the two rules exactly as measured on the live site (owner's option B): the bar scrolls inside itself instead of widening the page
  const fitCss = () => {
    const at = php.indexOf('<style id="rv-sector-bar-fit-css">');
    const block = php.slice(at, php.indexOf("'</style>'", at));
    return [...block.matchAll(/\.\s*'([^']*)'/g)].map((m) => m[1]);
  };
  it("1.3.0 (#118): the four Astra wrappers that hold the bar get min-width:0, and nothing else", () => {
    const [wrappers] = fitCss();
    expect(wrappers).toBe(".site-header-section:has(.rv-sector-bar),.site-header-section>.ast-builder-layout-element:has(.rv-sector-bar),.ast-header-html:has(.rv-sector-bar),.ast-builder-html-element:has(.rv-sector-bar){min-width:0}");
    expect(wrappers.replace(/\{min-width:0\}$/, "").split(",").every((sel) => sel.endsWith(":has(.rv-sector-bar)"))).toBe(true);
    expect(wrappers).not.toMatch(/overflow|max-width|display|grid|flex|!important|@media/);
  });
  it("1.3.0 (#118): only the header row that holds the bar may reach the window edge; its left edge stays on the 1080px frame", () => {
    const rules = fitCss();
    expect(rules).toHaveLength(2);
    expect(rules[1]).toBe("#ast-desktop-header .ast-builder-grid-row-container.ast-container:has(.rv-sector-bar){max-width:none!important;width:auto!important;margin-left:max(20px,calc((100% - 1080px) / 2))!important;margin-right:0!important}");
    // the same left edge as the site's frame (max-width 1080px, width calc(100% - 40px), centred): max(20px, (100% - 1080px) / 2)
    const [selector, declarations] = rules[1].split("{");
    expect(selector.endsWith(":has(.rv-sector-bar)")).toBe(true);
    // only the frame's width and side margins change: no overflow, layout, padding or media rules
    expect(declarations).not.toMatch(/overflow|display|grid|flex|padding|@media/);
  });
  it("1.3.0 (#118): the fit style prints on every front-end page, also where the button is hidden (administrators, Contact Us)", () => {
    const at = php.indexOf("rv-sector-bar-fit-css");
    const block = php.slice(php.lastIndexOf("add_action(", at), at);
    expect(block).toContain("if ( is_admin() || is_feed() ) {");
    expect(block).not.toContain("rv_contribute_visible()");
    expect(php.match(/rv-sector-bar-fit-css/g)?.length).toBe(1);
  });
  it("1.3.0 (#118): the button's own style still prints only when the button can show", () => {
    const at = php.indexOf('<style id="rv-contribute-btn-css">');
    expect(php.slice(php.lastIndexOf("add_action(", at), at)).toContain("if ( ! rv_contribute_visible() ) {");
  });
  it("makes no network or storage calls and edits no other plugin", () => {
    expect(php).not.toMatch(/fetch\(|XMLHttpRequest|localStorage|wp_remote_|update_option|file_put_contents/);
  });
});
