// Regression for the five Admin "not set up" errors (29-11-2026: Publish Requests, Moderation, Sector Forms, Sectors, Plugins), on
// databases built migration by migration through the runner's own applyFile (helpers/migratedClone), signed in as an administrator:
//   * on a database that lacks migrations, each page's API answers 503 NOT_SET_UP in PLAIN words for the administrator ("<feature>
//     not set up yet. Contact your developer.", no migration numbers), and the server log names the migrations this database lacks
//     and the missing table or column (never data); on 031 all five answer 200;
//   * every admin page shows one plain banner at the top while migrations are missing ("Some features aren't set up yet, contact your
//     developer.", SchemaBanner), and nothing once all are applied;
//   * when the server starts, one log line names the database (endpoint, deployment) and lists each missing migration (instrumentation).
// In-process databases only; nothing here can reach a real server.
import React from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { createSessionToken } from "../src/lib/session";
import { setPool } from "./helpers/currentPool";
import { migratedClone } from "./helpers/migratedClone";

const m = vi.hoisted(() => ({ cookie: undefined as string | undefined }));
vi.mock("../src/lib/db", async () => { const c = await import("./helpers/currentPool"); return { get pool() { return c.getPool(); } }; });
vi.mock("next/headers", () => ({ cookies: async () => ({ get: (n: string) => (n === "rv_session" && m.cookie ? { name: n, value: m.cookie } : undefined) }) }));
vi.mock("next/navigation", () => ({ redirect: (to: string) => { throw new Error("REDIRECT:" + to); }, useRouter: () => ({ push: vi.fn(), replace: vi.fn(), refresh: vi.fn() }), usePathname: () => "/admin/plugins" }));
vi.mock("next/font/google", () => ({ Bricolage_Grotesque: () => ({ variable: "font-display" }), Mulish: () => ({ variable: "font-body" }) }));

import { GET as reviewPortal } from "../src/app/api/review/portal/route";
import { GET as sectorForms } from "../src/app/api/admin/portal/sector-forms/route";
import { GET as sectorCounts } from "../src/app/api/admin/sector-counts/route";
import { GET as plugins } from "../src/app/api/admin/plugins/route";
import SchemaBanner from "../src/app/admin/_components/SchemaBanner";
import AdminLayout from "../src/app/admin/layout";
import ModerationLayout from "../src/app/(reviewer)/admin/moderation/layout";
import { __resetSchemaGapCache, databaseIdentity, migrationsPhrase, missingMigrations, missingMigrationsCached, neonEndpoint, startupSchemaCheck } from "../src/lib/schemaGap";
import { register } from "../src/instrumentation";

const SECRET = "unit-test-secret-unit-test-secret-1234";
type Pg = Awaited<ReturnType<typeof migratedClone>>["pg"];
const upTo = (last: string) => migratedClone((id) => id <= last);
const logged = () => vi.mocked(console.error).mock.calls.map((c) => String(c[0]));
async function asAdmin(pg: Pg) {
  setPool(pg);
  const id = String(((await pg.query("INSERT INTO users (full_name, email, mobile, role, password_hash, email_verification) VALUES ('The Boss', 'boss@example.com', '9876543210', 'admin', 'x', 'email') RETURNING id")).rows[0] as { id: unknown }).id);
  m.cookie = createSessionToken({ id, role: "admin" }, false, Date.now(), { SESSION_SECRET: SECRET } as never).token;
}
const PAGES = {
  "Publish Requests": () => reviewPortal(new Request("http://localhost/api/review/portal?view=requests")),
  Moderation: () => reviewPortal(new Request("http://localhost/api/review/portal?view=moderation")),
  "Sector Forms": () => sectorForms(new Request("http://localhost/api/admin/portal/sector-forms")),
  Sectors: () => sectorCounts(new Request("http://localhost/api/admin/sector-counts")),
  Plugins: () => plugins(new Request("http://localhost/api/admin/plugins")),
} as const;
const answer = async (page: keyof typeof PAGES) => { const r = await PAGES[page](); return { status: r.status, body: await r.json() }; };

beforeEach(() => { vi.stubEnv("SESSION_SECRET", SECRET); vi.spyOn(console, "error").mockImplementation(() => undefined); vi.spyOn(console, "log").mockImplementation(() => undefined); __resetSchemaGapCache(); });
afterEach(() => { vi.unstubAllEnvs(); vi.restoreAllMocks(); m.cookie = undefined; });

describe("migrationsPhrase", () => {
  it("names one migration, two, a run, and a mix", () => {
    expect(migrationsPhrase(["031"])).toBe("migration 031");
    expect(migrationsPhrase(["030", "031"])).toBe("migrations 030 and 031");
    expect(migrationsPhrase(Array.from({ length: 21 }, (_, i) => String(11 + i).padStart(3, "0")))).toBe("migrations 011 to 031");
    expect(migrationsPhrase(["012", "020", "027", "028", "029", "030", "031"])).toBe("migrations 012, 020 and 027 to 031");
    expect(migrationsPhrase([])).toBe("");
  });
});

describe("the five Admin pages on a database that has migrations 001-010 only (the state seen in the SQL editor on 26-11)", () => {
  it("each answers 503 NOT_SET_UP in plain words (no migration numbers); the log names the missing migrations and the missing table", async () => {
    const { pg } = await upTo("010");
    await asAdmin(pg);
    const subjects = { "Publish Requests": "Reviewing is", Moderation: "Reviewing is", "Sector Forms": "Sectors are", Sectors: "Contributions are", Plugins: "Plugins are" } as const;
    for (const page of Object.keys(PAGES) as (keyof typeof PAGES)[]) {
      const a = await answer(page);
      expect([page, a.status, a.body.success, a.body.error]).toEqual([page, 503, false, "NOT_SET_UP"]);
      expect(a.body.message, page).toBe(`${subjects[page]} not set up yet. Contact your developer.`);
      expect(a.body.message, page).not.toMatch(/relation|SELECT|pg_|migration|Settings/);
    }
    expect(logged()).toEqual(expect.arrayContaining([
      expect.stringMatching(/^review portal: not set up \(missing: .*sectors/),
      'admin sector forms: database error 42P01 (relation "sectors" does not exist)',
      'admin sector counts: database error 42P01 (relation "sectors" does not exist)',
      'admin plugins: database error 42P01 (relation "plugins" does not exist)',
      "not set up: Plugins; this database lacks migrations 011 to 031 (docs/migrations.md)",
      "not set up: Reviewing; this database lacks migrations 011 to 031 (docs/migrations.md)",
    ]));
    await pg.close();
  });
});

describe("Plugins on a database without 030 / 031, and all five on 031", () => {
  it("029: Plugins says plainly it is not set up (the log names migrations 030 and 031); the four other pages answer 200", async () => {
    const { pg } = await upTo("029");
    await asAdmin(pg);
    const p = await answer("Plugins");
    expect([p.status, p.body.message]).toEqual([503, "Plugins are not set up yet. Contact your developer."]);
    expect(logged()).toContain("not set up: Plugins; this database lacks migrations 030 and 031 (docs/migrations.md)");
    for (const page of ["Publish Requests", "Moderation", "Sector Forms", "Sectors"] as const) expect([page, (await answer(page)).status]).toEqual([page, 200]);
    await pg.close();
  });
  it("030 without 031: Plugins says plainly it is not set up; the log names migration 031 and the missing column", async () => {
    const { pg } = await upTo("030");
    await asAdmin(pg);
    const p = await answer("Plugins");
    expect([p.status, p.body.message]).toEqual([503, "Plugins are not set up yet. Contact your developer."]);
    expect(logged()).toContain("not set up: Plugins; this database lacks migration 031 (docs/migrations.md)");
    expect(logged()).toContain('admin plugins: database error 42703 (column "wp_state" does not exist)');
    await pg.close();
  });
  it("031: all five answer 200, and nothing is logged", async () => {
    const { pg } = await upTo("031");
    await asAdmin(pg);
    for (const page of Object.keys(PAGES) as (keyof typeof PAGES)[]) expect([page, (await answer(page)).status]).toEqual([page, 200]);
    expect(logged()).toEqual([]);
    await pg.close();
  });
});

describe("the warning on every admin page (SchemaBanner, read by the two admin layouts)", () => {
  it("one short plain line in the existing setup-notice design: no migration numbers, no commands, no link to a developer block", () => {
    const h = renderToStaticMarkup(SchemaBanner({ ids: ["030", "031"] })!);
    expect(h).toContain('class="adm-note setup"'); expect(h).toContain('role="status"');
    expect(h).toContain("Some features aren&#x27;t set up yet, contact your developer.");
    expect(h).not.toMatch(/migration|030|031|href=|npm|db:migrate/);
    expect(renderToStaticMarkup(SchemaBanner({ ids: ["031"] })!)).toBe(h); // the same line whatever is missing
    expect(SchemaBanner({ ids: [] })).toBeNull(); expect(SchemaBanner({ ids: null })).toBeNull();
  });
  it("the admin pages and Moderation show it to an administrator on a 029 database, above the page; never to a moderator; not on 031", async () => {
    const old = await upTo("029");
    await asAdmin(old.pg);
    const admin = renderToStaticMarkup((await AdminLayout({ children: React.createElement("p", null, "PAGE BODY") }))!);
    expect(admin).toContain("Some features aren&#x27;t set up yet, contact your developer.");
    expect(admin.indexOf("data-schema-banner")).toBeLessThan(admin.indexOf("PAGE BODY"));
    expect(renderToStaticMarkup((await ModerationLayout({ children: React.createElement("p", null, "PAGE BODY") }))!)).toContain("data-schema-banner");
    const mod = String(((await old.pg.query("INSERT INTO users (full_name, email, mobile, role, password_hash, email_verification, is_moderator) VALUES ('Ravi Kumar', 'mod@example.com', '9876543210', 'TC', 'x', 'email', true) RETURNING id")).rows[0] as { id: unknown }).id);
    m.cookie = createSessionToken({ id: mod, role: "TC" }, false, Date.now(), { SESSION_SECRET: SECRET } as never).token;
    const asMod = renderToStaticMarkup((await ModerationLayout({ children: React.createElement("p", null, "PAGE BODY") }))!);
    expect(asMod).toContain("PAGE BODY"); expect(asMod).not.toContain("data-schema-banner");
    await old.pg.close();
    __resetSchemaGapCache();
    const now = await upTo("031");
    await asAdmin(now.pg);
    expect(renderToStaticMarkup((await AdminLayout({ children: React.createElement("p", null, "PAGE BODY") }))!)).not.toContain("data-schema-banner");
    await now.pg.close();
  });
  it("the list is read at most once a minute (one schema read per server instance), and is null when the schema cannot be read", async () => {
    const { pg } = await upTo("031");
    let reads = 0;
    const counting = { query: (sql: string, p?: unknown[]) => { reads++; return pg.query(sql, p as never); } };
    expect(await missingMigrationsCached(counting, 1000)).toEqual([]); const first = reads;
    expect(await missingMigrationsCached(counting, 1000 + 59_000)).toEqual([]);
    expect(first).toBeGreaterThan(0); expect(reads).toBe(first);
    await missingMigrationsCached(counting, 1000 + 61_000); expect(reads).toBeGreaterThan(first); // a minute later it reads again
    __resetSchemaGapCache();
    expect(await missingMigrationsCached({ query: async () => { throw Object.assign(new Error("connect ECONNREFUSED"), { code: "ECONNREFUSED" }); } })).toBeNull();
    expect(await missingMigrations({ query: async () => { throw new Error("no"); } })).toBeNull();
    await pg.close();
  });
});

describe("the check when the server starts (src/instrumentation.ts)", () => {
  // a made-up Neon address and deployment: the line names the database, its endpoint (which names the Neon branch) and the deployment
  const LIVE = { DATABASE_URL: ["postgresql://app_user:", "s3cret-pw", "@ep-cool-darkness-123456-pooler.c-2.us-east-2.aws.", "neon.tech/neondb?sslmode=require"].join(""), // made up, joined so no scanner mistakes it for one
    VERCEL_ENV: "production", VERCEL_GIT_COMMIT_REF: "main", VERCEL_GIT_COMMIT_SHA: "9889d70abcdef0123" } as unknown as NodeJS.ProcessEnv;
  const WHO = 'database "neondb" on Neon endpoint ep-cool-darkness-123456 (Vercel production, git branch main, commit 9889d70)';
  it("logs loudly when the database is behind (naming the database, listing each missing migration), quietly when it is not, never waits forever", async () => {
    const log = { error: vi.fn(), info: vi.fn() };
    const old = await upTo("029");
    expect(await startupSchemaCheck(old.pg as never, log, 8000, LIVE)).toEqual(["030", "031"]);
    expect(log.error).toHaveBeenCalledWith(`schema check: DATABASE BEHIND THE CODE: ${WHO} lacks 2 migrations (migrations 030 and 031): 030 contribution portal data, 031 plugin states. The features that need them answer "not set up" until they are applied (docs/migrations.md).`);
    for (const [line] of log.error.mock.calls) expect(String(line)).not.toMatch(/s3cret|app_user|sslmode/); // never the password or the user
    await old.pg.close();
    const now = await upTo("031");
    log.error.mockClear();
    expect(await startupSchemaCheck(now.pg as never, log, 8000, LIVE)).toEqual([]);
    expect(log.info).toHaveBeenCalledWith(`schema check: every migration is applied on ${WHO}.`); expect(log.error).not.toHaveBeenCalled();
    await now.pg.close();
    expect(await startupSchemaCheck({ query: () => new Promise(() => undefined) } as never, log, 50, {} as NodeJS.ProcessEnv)).toBeNull();
    expect(log.error).toHaveBeenCalledWith('schema check: database "?" on an address that could not be read: the database did not answer within 0.05 seconds; its migrations could not be checked.');
  });
  it("names the database: the Neon endpoint id (which names the branch in the Neon console) or the host, the schema when not public; never secrets", () => {
    expect(neonEndpoint("ep-cool-darkness-123456-pooler.c-2.us-east-2.aws.neon.tech")).toBe("ep-cool-darkness-123456");
    expect(neonEndpoint("ep-cool-darkness-123456.us-east-2.aws.neon.tech")).toBe("ep-cool-darkness-123456");
    expect(neonEndpoint("db.example.com")).toBe(""); expect(neonEndpoint("ep-x.neon.tech.evil.example")).toBe("");
    expect(databaseIdentity({ DATABASE_URL: "postgresql://u:pw@127.0.0.1:55432/rvcw_e2e" } as unknown as NodeJS.ProcessEnv)).toBe('database "rvcw_e2e" on host 127.0.0.1:55432');
    expect(databaseIdentity(LIVE, "rv")).toBe(WHO.replace('"neondb"', '"neondb" (schema "rv")'));
    expect(databaseIdentity(LIVE)).not.toMatch(/s3cret|app_user/);
  });
  it("register() runs it on the Node.js server, and never while the app is being built", async () => {
    const old = await upTo("029");
    setPool(old.pg);
    vi.stubEnv("NEXT_RUNTIME", "nodejs"); vi.stubEnv("NEXT_PHASE", "phase-production-build");
    await register(); await new Promise((r) => setTimeout(r, 300));
    expect(logged()).toEqual([]);
    vi.stubEnv("NEXT_PHASE", "phase-production-server");
    await register();
    await vi.waitFor(() => expect(logged().some((l) => l.startsWith("schema check: DATABASE BEHIND THE CODE: database ") && l.includes("(migrations 030 and 031): 030 contribution portal data, 031 plugin states"))).toBe(true), { timeout: 10000 });
    await old.pg.close();
  });
});
