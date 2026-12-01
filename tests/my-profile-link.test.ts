// The owner's "My Profile" request (Student Dashboard PR): the plain link <a href=".../dashboard/profile">My Profile</a> (no class) must
// not be rendered by any portal, and the header menu's own item <a class="dropdown-item rv-hm-item">My profile</a> must stay.
// Finding: none of our code renders the plain link; it comes from the website's Astra "HTML 1" header element (an old account widget
// typed into the WordPress Customizer), which is removed there by hand. This guards our side: no portal, no plugin, no shared script.
import { readdirSync, readFileSync, statSync } from "node:fs";
import { join } from "node:path";
import { describe, expect, it } from "vitest";

const walk = (dir: string): string[] => readdirSync(dir).flatMap((f) => { const p = join(dir, f); return statSync(p).isDirectory() ? walk(p) : [p]; });
const CODE = [...walk("src"), ...walk("public"), ...walk("frontend/wordpress/plugins")].filter((f) => /\.(tsx?|jsx?|php|html|css)$/.test(f) && !f.includes("vendor"));

describe("the plain \"My Profile\" link", () => {
  it("is rendered by no portal page, no shared script and none of our WordPress plugins", () => {
    const hits = CODE.filter((f) => /My Profile/.test(readFileSync(f, "utf8"))); // capital P: the plain link's label
    expect(hits).toEqual([]);
  });

  it("the header menu keeps its own \"My profile\" item (class dropdown-item rv-hm-item) for members and administrators, drawn from one list", () => {
    const js = readFileSync("public/rv-header-menu.js", "utf8");
    expect(js).toMatch(/\{ label: "My profile", role: "member", base: "app", path: "\/dashboard\/profile"[^}]*enabled: true/);
    expect(js).toMatch(/\{ label: "My profile", role: "admin", base: "app", path: "\/admin\/settings#profile"[^}]*enabled: true/);
    expect(js).toMatch(/el\("a", "dropdown-item rv-hm-item"\)/); // the item's markup (tests/header-menu-script.test.tsx draws it)
  });
});
