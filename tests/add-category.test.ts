// "+ Add Category" (Upload Files) on the server: POST and GET /api/categories (administrators only, decided on the server), the
// database's own refusal of a second category with the same name, the slug made from the name, the Audit Log line, the new category
// in the admin pages and in the public Find a Service list, an upload into it end to end (staging with category_id, confirm, one live
// dataset per category, search by ?category=), and a database without migration 032 (GET: the six built-in categories; POST: 503 in
// plain words; uploads keep working with the slug only). Migration 032 itself: safe to run twice, and its rollback. PGlite only.
import { PGlite } from "@electric-sql/pglite";
import { readFileSync } from "node:fs";
import { resolve } from "node:path";
import { renderToStaticMarkup } from "react-dom/server";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { seedUser, testDb } from "./helpers";
import { setPool } from "./helpers/currentPool";
import { migratedClone } from "./helpers/migratedClone";
import { createSessionToken } from "../src/lib/session";
import { applyFile } from "../scripts/migrate.mjs";

const m = vi.hoisted(() => ({ cookie: undefined as string | undefined, revalidated: [] as string[] }));
vi.mock("../src/lib/db", async () => { const c = await import("./helpers/currentPool"); return { get pool() { return c.getPool(); } }; });
vi.mock("next/headers", () => ({ cookies: async () => ({ get: (n: string) => (n === "rv_session" && m.cookie ? { name: n, value: m.cookie } : undefined) }) }));
vi.mock("next/navigation", () => ({ redirect: (to: string) => { throw new Error("REDIRECT:" + to); }, useRouter: () => ({ push: vi.fn(), replace: vi.fn(), refresh: vi.fn() }) }));
vi.mock("next/cache", () => ({ revalidatePath: (p: string) => { m.revalidated.push(p); } }));

import { GET as list, POST as add } from "../src/app/api/categories/route";
import { GET as publicCategories } from "../src/app/api/services/categories/route";
import { POST as upload } from "../src/app/api/services/upload/route";
import { POST as confirm } from "../src/app/api/services/upload/confirm/route";
import { GET as search } from "../src/app/api/services/search/route";
import UploadPage from "../src/app/admin/upload/page";
import CategoriesPage from "../src/app/admin/categories/page";
import DatasetsPage from "../src/app/admin/datasets/page";
import { freeSlug, slugify } from "../src/lib/serviceCategories";
import { CATEGORY_PAGES } from "../src/lib/categoryPages";

const SECRET = "unit-test-secret-unit-test-secret-1234";
const SIX = ["atl-labs", "robotics-labs", "stem-labs", "3d-printing-facilities", "robotics-training-centres", "innovation-centres"];
const sql = async (q: string, p?: unknown[]) => (await testDb().raw.query(q, p as never)).rows as any[];
const read = (p: string) => readFileSync(resolve(p), "utf8");
const signIn = (id: string, role: string) => { m.cookie = createSessionToken({ id, role }, false, Date.now(), { SESSION_SECRET: SECRET } as never).token; };
const post = (body: unknown, headers: Record<string, string> = {}) =>
  new Request("http://localhost/api/categories", { method: "POST", headers: { "content-type": "application/json", ...headers }, body: typeof body === "string" ? body : JSON.stringify(body) });
const addCategory = async (body: unknown) => { const r = await add(post(body)); return { status: r.status, body: await r.json(), headers: r.headers }; };
const getList = async () => { const r = await list(new Request("http://localhost/api/categories")); return { status: r.status, body: await r.json() }; };
const html = async (n: Promise<unknown>) => renderToStaticMarkup((await n) as React.ReactElement);
// the Audit Log is append-only and outlives the per-test reset: look only at the lines a test wrote
const auditMark = async () => Number((await sql("select coalesce(max(id), 0)::int m from audit_log"))[0].m);
const auditSince = (mark: number) => sql("select actor_id::text, actor_name, actor_role, action, target_type, target_id::int, meta from audit_log where id > $1 order by id", [mark]);

const HEAD = "School Name,State,District,Pincode,UDISE Code\n";
const TOOLS = HEAD + ["Tool One,Andhra Pradesh,Guntur,522005,1", "Tool Two,Telangana,Warangal,506002,2"].join("\n");
const TOOLS2 = HEAD + ["Tool Replacement,Andhra Pradesh,Guntur,522005,9"].join("\n");
const ATL = HEAD + ["Atl One,Andhra Pradesh,Guntur,522005,11"].join("\n");
const uploadReq = (text: string, category: string) => {
  const fd = new FormData();
  fd.set("file", new File([text], "data.csv", { type: "text/csv" }));
  fd.set("category", category);
  return new Request("http://localhost/api/services/upload", { method: "POST", body: fd });
};
const confirmReq = (datasetId: unknown) => new Request("http://localhost/api/services/upload/confirm", { method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify({ datasetId }) });
async function goLive(text: string, category: string) {
  const up = await (await upload(uploadReq(text, category))).json();
  expect(up.success, JSON.stringify(up)).toBe(true);
  expect((await confirm(confirmReq(up.datasetId))).status).toBe(200);
  return up;
}
const find = async (qs: string) => { const r = await search(new Request("http://localhost/api/services/search" + qs)); return { status: r.status, body: await r.json() }; };

let admin: { id: string };
let logs: string[];
beforeEach(async () => {
  vi.stubEnv("SESSION_SECRET", SECRET);
  m.cookie = undefined; m.revalidated = []; logs = [];
  for (const fn of ["log", "error", "warn", "info"] as const) vi.spyOn(console, fn).mockImplementation((...a) => void logs.push(a.map(String).join(" ")));
  admin = await seedUser({ email: "boss@example.com", role: "admin", fullName: "The Boss" });
});
afterEach(() => { vi.unstubAllEnvs(); vi.restoreAllMocks(); m.cookie = undefined; });

describe("who may add a category (checked on the server)", () => {
  it("signed out: 401 (the convention of every admin API); a member, a moderator and a moderator account: 403; nothing is written", async () => {
    expect((await addCategory({ name: "Business Tools" })).status).toBe(401);
    expect((await getList()).status).toBe(401);
    const member = await seedUser({ email: "member@example.com", role: "ST" });
    const mod = await seedUser({ email: "mod@example.com", role: "TC" });
    const modAccount = await seedUser({ email: "mod2@example.com", role: "moderator" });
    await sql("update users set is_moderator = true where id = any($1::bigint[])", [[mod.id, modAccount.id]]);
    for (const [u, role] of [[member, "ST"], [mod, "TC"], [modAccount, "moderator"]] as const) {
      signIn(u.id, role);
      const r = await addCategory({ name: "Business Tools" });
      expect([role, r.status, r.body.error]).toEqual([role, 403, "FORBIDDEN"]);
      expect((await getList()).status, role).toBe(403);
    }
    signIn(member.id, "admin"); // a token that CLAIMS admin: the role comes from the database
    expect((await addCategory({ name: "Business Tools" })).status).toBe(403);
    expect(await sql("select count(*)::int n from service_categories")).toEqual([{ n: 6 }]);
    expect(m.revalidated).toEqual([]);
  });

  it("an administrator adds one: 201 with the slug made from the name, created_by, sort order after the six, one Audit Log line", async () => {
    signIn(admin.id, "admin");
    const mark = await auditMark();
    const r = await addCategory({ name: "  Business   Tools ", description: "  Tools for school businesses.  " });
    expect(r.status).toBe(201);
    expect(r.headers.get("cache-control")).toBe("no-store");
    expect(r.body).toMatchObject({ success: true, category: { slug: "business-tools", name: "Business Tools", description: "Tools for school businesses." }, message: "Category 'Business Tools' added" });
    expect(Number.isInteger(r.body.category.id)).toBe(true);
    expect(await sql("select slug, name, description, is_active, sort_order, created_by::text from service_categories where slug = 'business-tools'"))
      .toEqual([{ slug: "business-tools", name: "Business Tools", description: "Tools for school businesses.", is_active: true, sort_order: 70, created_by: admin.id }]);
    expect(await auditSince(mark))
      .toEqual([{ actor_id: admin.id, actor_name: "The Boss", actor_role: "admin", action: "category_add", target_type: "category", target_id: r.body.category.id, meta: { slug: "business-tools", name: "Business Tools" } }]);
    expect(m.revalidated).toEqual([...CATEGORY_PAGES]);
    expect(CATEGORY_PAGES).toEqual(["/admin/upload", "/admin/categories", "/admin/datasets", "/admin/reports", "/admin/dashboard"]);
  });

  it("an administrator who must change the password first, and a browser request from another site, are refused", async () => {
    signIn(admin.id, "admin");
    expect((await add(post({ name: "Business Tools" }, { origin: "https://evil.example" }))).status).toBe(403);
    await sql("update users set must_change_password = true where id = $1", [admin.id]);
    expect((await addCategory({ name: "Business Tools" })).body.error).toBe("PASSWORD_CHANGE_REQUIRED");
    expect(await sql("select count(*)::int n from service_categories")).toEqual([{ n: 6 }]);
  });
});

describe("the name is checked on the server", () => {
  beforeEach(() => signIn(admin.id, "admin"));
  it.each([
    [{ name: "" }, "Enter a category name."], [{ name: "   " }, "Enter a category name."], [{}, "Enter a category name."], [{ name: 42 }, "Enter a category name."],
    [{ name: "A" }, "The category name needs at least 2 characters."], [{ name: " B " }, "The category name needs at least 2 characters."],
    [{ name: "x".repeat(61) }, "The category name can have at most 60 characters."],
    [{ name: "<b>Labs</b>" }, "The category name needs a letter or number and cannot contain < or >."], [{ name: "--" }, "The category name needs a letter or number and cannot contain < or >."],
    [{ name: "Labs", description: "x".repeat(501) }, "The description can have at most 500 characters."], [{ name: "Labs", description: 5 }, "The description must be text."],
  ])("%j is refused with 400 and nothing is written", async (body, message) => {
    const r = await addCategory(body);
    expect([r.status, r.body.error, r.body.message]).toEqual([400, "VALIDATION_FAILED", message]);
    expect(await sql("select count(*)::int n from service_categories")).toEqual([{ n: 6 }]);
  });
  it("exactly 2 and exactly 60 characters (after trimming) are fine; a body that is not JSON is a 400", async () => {
    expect((await addCategory({ name: " AB " })).body.category).toMatchObject({ name: "AB", slug: "ab" });
    expect((await addCategory({ name: "y".repeat(60) })).status).toBe(201);
    expect((await add(post("{not json"))).status).toBe(400);
  });
});

describe("the same name twice", () => {
  beforeEach(() => signIn(admin.id, "admin"));
  it("in another letter case, or with spaces around it, answers 409 naming the existing category", async () => {
    const mark = await auditMark();
    expect((await addCategory({ name: "Business Tools" })).status).toBe(201);
    for (const name of ["business tools", "  BUSINESS TOOLS  ", "Business  Tools", "atl labs"]) {
      const r = await addCategory({ name });
      expect([name, r.status, r.body.error]).toEqual([name, 409, "DUPLICATE"]);
    }
    expect((await addCategory({ name: "business tools" })).body.message).toBe('A category named "Business Tools" already exists.');
    expect((await addCategory({ name: "ATL LABS" })).body.message).toBe('A category named "ATL Labs" already exists.');
    expect(await sql("select count(*)::int n from service_categories")).toEqual([{ n: 7 }]);
    expect((await auditSince(mark)).map((a) => a.meta.name)).toEqual(["Business Tools"]); // only the one that was added
  });
  it("is refused by the DATABASE itself (unique index on lower(name)), whatever the application does", async () => {
    await addCategory({ name: "Business Tools" });
    await expect(sql("insert into service_categories (slug, name) values ('another-slug', 'business tools')")).rejects.toMatchObject({ code: "23505" });
    await expect(sql("insert into service_categories (slug, name) values ('another-slug', 'BUSINESS TOOLS')")).rejects.toThrow(/service_categories_name_uq/);
    await expect(sql("insert into service_categories (slug, name) values ('padded', ' Padded ')")).rejects.toThrow(/service_categories_name_ck/); // stored trimmed only
    await expect(sql("insert into service_categories (slug, name) values ('Bad Slug', 'Fine Name')")).rejects.toThrow(/service_categories_slug_ck/);
  });
  it("a slug that is taken gets -2, -3 ... (the name differs, the slug would not)", async () => {
    expect((await addCategory({ name: "ATL-Labs!" })).body.category.slug).toBe("atl-labs-2");
    expect((await addCategory({ name: "ATL (Labs)" })).body.category.slug).toBe("atl-labs-3");
    expect((await addCategory({ name: "Café Labs" })).body.category.slug).toBe("cafe-labs");
    expect((await addCategory({ name: "రోబోటిక్స్ ల్యాబ్స్" })).body.category).toMatchObject({ slug: "category", name: "రోబోటిక్స్ ల్యాబ్స్" });
    expect(slugify("  3D -- Printing & Design  ")).toBe("3d-printing-design");
    expect(slugify("a".repeat(70))).toHaveLength(60);
    expect(freeSlug("a".repeat(60), new Set(["a".repeat(60)]))).toBe("a".repeat(58) + "-2");
  });
});

describe("the new category everywhere the categories are shown", () => {
  beforeEach(() => signIn(admin.id, "admin"));
  it("GET /api/categories lists the active categories alphabetically (ignoring case), the new one included", async () => {
    await addCategory({ name: "business tools" });
    await addCategory({ name: "Zebra Labs" });
    const r = await getList();
    expect(r.status).toBe(200);
    expect(r.body.categories.map((c: any) => c.name)).toEqual(["3D Printing Facilities", "ATL Labs", "business tools", "Innovation Centres", "Robotics Labs", "Robotics Training Centres", "STEM Labs", "Zebra Labs"]);
    expect(Object.keys(r.body.categories[0]).sort()).toEqual(["description", "id", "name", "slug"]);
  });
  it("the public Find a Service list has it after the six (sort order, then name), same answer shape and cache headers", async () => {
    await addCategory({ name: "Business Tools" });
    m.cookie = undefined;
    const r = await publicCategories(new Request("http://localhost/api/services/categories"));
    expect(r.headers.get("cache-control")).toBe("public, s-maxage=60, stale-while-revalidate=30");
    const body = await r.json();
    expect(body.categories.map((c: any) => c.slug)).toEqual([...SIX, "business-tools"]);
    expect(body.categories.at(-1)).toEqual({ slug: "business-tools", name: "Business Tools", aliases: [], active: false, count: 0, uploadedAt: null, isDemo: false });
  });
  it("the Upload Files page offers it in the alphabetical dropdown (also chosen from ?category=) with the + Add Category button", async () => {
    await addCategory({ name: "Business Tools" });
    const h = await html(UploadPage({ searchParams: Promise.resolve({ category: "business-tools" }) }));
    const options = [...h.matchAll(/<option value="([^"]*)"[^>]*>([^<]*)<\/option>/g)].map((x) => x[2]);
    expect(options).toEqual(["Choose a category…", "3D Printing Facilities", "ATL Labs", "Business Tools", "Innovation Centres", "Robotics Labs", "Robotics Training Centres", "STEM Labs"]);
    expect(h).toMatch(/<option value="business-tools" selected="">Business Tools<\/option>/);
    expect(h).toMatch(/<button type="button" class="btn primary" aria-haspopup="dialog">\+ Add Category<\/button>/);
    expect(await html(UploadPage({ searchParams: Promise.resolve({ category: "made-up" }) }))).toMatch(/<option value="" selected="">Choose a category…<\/option>/);
  });
  it("Manage Categories and Manage Datasets list it like the six", async () => {
    await addCategory({ name: "Business Tools" });
    const cats = await html(CategoriesPage());
    expect(cats).toContain("Business Tools");
    expect(cats).toContain('href="/admin/upload?category=business-tools"');
    const ds = await html(DatasetsPage({ searchParams: Promise.resolve({ category: "business-tools" }) }));
    expect(ds).toMatch(/<a aria-current="page" href="\/admin\/datasets\?category=business-tools">Business Tools<\/a>|<a href="\/admin\/datasets\?category=business-tools" aria-current="page">Business Tools<\/a>/);
  });
});

describe("uploading into a category an administrator added", () => {
  beforeEach(() => signIn(admin.id, "admin"));
  it("stages with category_id, goes live, is searchable by ?category=<new slug>, and keeps one live dataset per category", async () => {
    const cat = (await addCategory({ name: "Business Tools" })).body.category;
    const up = await goLive(TOOLS, "business-tools");
    expect(up.category).toEqual({ slug: "business-tools", name: "Business Tools" });
    expect(await sql("select category, category_id, status from service_datasets")).toEqual([{ category: "business-tools", category_id: cat.id, status: "active" }]);
    const s = await find("?category=business-tools&pageSize=50");
    expect(s.status).toBe(200);
    expect(s.body.category).toEqual({ slug: "business-tools", name: "Business Tools", active: true });
    expect(s.body.results.map((r: any) => r.schoolName)).toEqual(["Tool One", "Tool Two"]);
    // a second file replaces it (the other categories are untouched) and the database still allows only one live dataset in it
    await goLive(ATL, "atl-labs");
    await goLive(TOOLS2, "business-tools");
    expect((await find("?category=business-tools")).body.results.map((r: any) => r.schoolName)).toEqual(["Tool Replacement"]);
    expect((await find("?category=atl-labs")).body.total).toBe(1);
    expect(await sql("select category, status, count(*)::int n from service_datasets group by 1, 2 order by 1, 2")).toEqual([
      { category: "atl-labs", status: "active", n: 1 }, { category: "business-tools", status: "active", n: 1 }, { category: "business-tools", status: "superseded", n: 1 },
    ]);
    await expect(sql("update service_datasets set status = 'active' where category = 'business-tools' and status = 'superseded'")).rejects.toThrow(/one_active_per_category|duplicate key/);
    // the public list counts it, the Manage Categories page shows its live file
    const pub = await (await publicCategories(new Request("http://localhost/api/services/categories"))).json();
    expect(pub.categories.find((c: any) => c.slug === "business-tools")).toMatchObject({ active: true, count: 1 });
    expect(await html(CategoriesPage())).toMatch(/Business Tools[\s\S]*Live/);
  });
  it("the existing categories still work, and their datasets point at their own rows", async () => {
    await addCategory({ name: "Business Tools" });
    await goLive(ATL, "atl-labs");
    expect(await sql("select d.category, d.category_id = c.id as same from service_datasets d join service_categories c on c.slug = 'atl-labs'")).toEqual([{ category: "atl-labs", same: true }]);
    expect((await find("?category=atl-labs")).body.category).toEqual({ slug: "atl-labs", name: "ATL Labs", active: true });
  });
  it("an unknown slug is still refused by the upload and by search", async () => {
    const r = await upload(uploadReq(TOOLS, "business-tools")); // not added
    expect(r.status).toBe(400);
    expect((await find("?category=business-tools")).status).toBe(400);
  });
});

describe("a database without migration 032 (the code goes live before the migration)", () => {
  const pgPool = (pg: PGlite) => {
    const fix = (rows: any[]) => rows.map((r) => Object.fromEntries(Object.entries(r).map(([k, v]) => [k, typeof v === "bigint" ? String(v) : v])));
    const query = async (s: string, p?: unknown[]) => { const r = await pg.query(s, p as never); return { rows: fix(r.rows as any[]), rowCount: r.affectedRows ?? r.rows.length }; };
    return { query, connect: async () => ({ query, release: () => undefined }) };
  };
  async function before032() {
    const { pg } = await migratedClone((id) => id < "032");
    setPool(pgPool(pg));
    const id = String(((await pg.query("INSERT INTO users (full_name, email, mobile, role, password_hash, email_verification) VALUES ('The Boss', 'boss@example.com', '9876543210', 'admin', 'x', 'email') RETURNING id")).rows[0] as { id: unknown }).id);
    signIn(id, "admin");
    return pg;
  }
  it("GET answers the six built-in categories (alphabetically, id null); POST answers 503 in plain words and logs what is missing", async () => {
    const pg = await before032();
    const g = await getList();
    expect(g.status).toBe(200);
    expect(g.body.categories.map((c: any) => [c.slug, c.id])).toEqual(["3d-printing-facilities", "atl-labs", "innovation-centres", "robotics-labs", "robotics-training-centres", "stem-labs"].map((s) => [s, null]));
    const r = await addCategory({ name: "Business Tools" });
    expect([r.status, r.body.error, r.body.message]).toEqual([503, "NOT_SET_UP", "Categories are not set up yet. Contact your developer."]);
    expect(r.body.message).not.toMatch(/migration|relation|032/);
    expect(logs.some((l) => /^not set up: Categories; this database lacks migrations? .*032/.test(l))).toBe(true);
    expect(m.revalidated).toEqual([]);
    await pg.close();
  });
  it("a bad name is still a 400 there (checked before the database), and uploads keep working with the slug only", async () => {
    const pg = await before032();
    expect((await addCategory({ name: "A" })).status).toBe(400);
    const up = await (await upload(uploadReq(ATL, "stem-labs"))).json();
    expect(up).toMatchObject({ success: true, category: { slug: "stem-labs", name: "STEM Labs" } });
    expect((await pg.query("select category, status from service_datasets")).rows).toEqual([{ category: "stem-labs", status: "staged" }]);
    expect((await upload(uploadReq(ATL, "business-tools"))).status).toBe(400);
    const pub = await (await publicCategories(new Request("http://localhost/api/services/categories"))).json();
    expect(pub.categories.map((c: any) => c.slug)).toEqual(SIX);
    await pg.close();
  });
});

describe("migration 032", () => {
  const runner = (pg: PGlite) => ({ setExpected: (n: string) => pg.query("select set_config('rv.expected_db', $1, false)", [n]), exec: (q: string) => pg.exec(q) });
  it("is safe to run again on a database that already has it (its trigger used to stop the second run), and keeps every row", async () => {
    signIn(admin.id, "admin");
    await addCategory({ name: "Business Tools" });
    await goLive(TOOLS, "business-tools");
    const before = await sql("select slug, name from service_categories order by id");
    const name = String((await sql("select current_database() d"))[0].d);
    await applyFile(runner(testDb().raw as unknown as PGlite), name, read("db/migrations/032_service_categories.sql"));
    expect(await sql("select slug, name from service_categories order by id")).toEqual(before);
    expect(await sql("select category, status from service_datasets")).toEqual([{ category: "business-tools", status: "active" }]);
    expect(await sql("select character_maximum_length n from information_schema.columns where table_name = 'service_datasets' and column_name = 'category'")).toEqual([{ n: 60 }]);
  });
  it("the rollback refuses while a category an administrator added exists, and puts the fixed list back once it is gone", async () => {
    const { pg, name } = await migratedClone();
    await pg.exec("insert into users (full_name, email, role, password_hash) values ('A', 'a@e.co', 'admin', 'x')");
    await pg.exec("insert into service_categories (slug, name) values ('business-tools', 'Business Tools')");
    await expect(applyFile(runner(pg), name, read("db/rollback/032_down.sql"))).rejects.toThrow(/an administrator added still exist/);
    expect((await pg.query("select count(*)::int n from service_categories")).rows).toEqual([{ n: 7 }]);
    await pg.exec("delete from service_categories where slug = 'business-tools'");
    await applyFile(runner(pg), name, read("db/rollback/032_down.sql"));
    expect((await pg.query("select to_regclass('service_categories') is null as gone")).rows).toEqual([{ gone: true }]);
    await expect(pg.exec("insert into service_datasets (uploaded_by, original_filename, file_sha256, row_count, status, category) values (1, 'f', repeat('a', 64), 0, 'staged', 'business-tools')"))
      .rejects.toThrow(/service_datasets_category_check/);
    await pg.close();
  });
});
