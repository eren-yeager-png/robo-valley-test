// The admin Plugins module is removed completely (the owner's brief, Part 3): no sidebar entry, no page, no API, no WordPress state
// reporting, no plugin wording on the admin screens; an old link to /admin/plugins lands on the Overview. Our own RoboValley WordPress
// plugin stays (it powers the website embed, the contribute buttons and the redirects). Fields a plugin once added are normal fields
// (migration 033, tests/migration-033.test.ts). Static checks plus the redirect route; nothing real is contacted.
import { existsSync, readdirSync, readFileSync, statSync } from "node:fs";
import { join } from "node:path";
import { describe, expect, it } from "vitest";
import { ADMIN_NAV } from "../src/app/admin/_components/nav";
import * as redirectRoute from "../src/app/admin/plugins/route";

const walk = (dir: string): string[] => readdirSync(dir).flatMap((f) => {
  const p = join(dir, f).replace(/\\/g, "/");
  return statSync(p).isDirectory() ? walk(p) : [p];
});
const read = (p: string) => readFileSync(p, "utf8");

describe("the admin Plugins module is gone", () => {
  it("no sidebar entry, and /admin/plugins answers a permanent redirect to the Overview (no page, no admin shell)", async () => {
    expect(ADMIN_NAV.map((n) => n.href)).not.toContain("/admin/plugins");
    expect(ADMIN_NAV.some((n) => /plugin/i.test(n.label))).toBe(false);
    expect(existsSync("src/app/admin/plugins/page.tsx")).toBe(false);
    expect(Object.keys(redirectRoute).filter((k) => /^[A-Z]+$/.test(k))).toEqual(["GET"]);
    const r = redirectRoute.GET(new Request("http://localhost:3000/admin/plugins?x=1"));
    expect(r.status).toBe(308);
    expect(r.headers.get("location")).toBe("http://localhost:3000/admin/dashboard");
  });

  it("its page, API routes, registry, client screen and WordPress reporting file are deleted", () => {
    for (const f of ["src/app/api/admin/plugins/route.ts", "src/app/api/admin/plugins/[key]/route.ts", "src/app/api/plugins/sync/route.ts", "src/lib/pluginRegistry.ts",
      "public/cw/js/plugins-admin.js", "frontend/wordpress/plugins/robovalley-contribution/plugin-fields.php"]) expect(existsSync(f), f).toBe(false);
    expect(existsSync("frontend/wordpress/plugins/robovalley-contribution/robovalley-contribution.php")).toBe(true); // OUR plugin stays
  });

  it("no leftover reference in the app, the portal screens, the demo, the seed or the WordPress plugin", () => {
    const files = [...walk("src"), ...walk("public/cw"), ...walk("frontend/wordpress/plugins/robovalley-contribution"), ...walk("frontend/wordpress/plugins/rv-contribution-v2"),
      "scripts/build-contribution-workflow.mjs", "scripts/seed-contribution-demo.mjs", "scripts/remove-demo-data.mjs", "docs/reference/contribution_demo.html"]
      .filter((f) => /\.(ts|tsx|js|mjs|php|css|html|txt)$/.test(f));
    expect(files.length).toBeGreaterThan(100);
    const MODULE = /plugins-admin|pluginRegistry|\/api\/admin\/plugins|\/api\/plugins\/sync|RV_PLUGIN_SYNC_SECRET|RV_CONTRIBUTION_SYNC_SECRET|PLUGIN_MANAGED|pluginName|pluginKey|rv-pp-src--plugin|Added by plugin|Plugin events|rv_contrib_plugin_sync\(|rv_contrib_sync_now|syncConfigured/;
    const hits = files.filter((f) => MODULE.test(read(f)));
    expect(hits).toEqual([]);
    // the plugin key column is read nowhere in the app any more (only the migrations and the seed's clean-up of an earlier demo know it)
    expect(walk("src").filter((f) => /plugin_key|FROM plugins\b|plugin_fields/.test(read(f)))).toEqual([]);
  });

  it("the Audit Log still shows lines the module wrote before (the log is append-only), but offers no Plugin events filter", async () => {
    const { STORED_GROUPS } = await import("../src/lib/auditLog");
    expect(STORED_GROUPS.map((g) => g[0])).not.toContain("plugins");
    const src = read("src/lib/auditLog.ts");
    expect(src).toContain('action.startsWith("plugin_")'); // an old line still reads in plain words
    expect(src).toContain('plugin: "Plugin"'); // and keeps its role label
  });
});
