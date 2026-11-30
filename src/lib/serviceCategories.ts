// The Find a Service categories: ONE source, the service_categories table (migration 032). An administrator adds one with
// "+ Add Category" on Upload Files (POST /api/categories, createCategory below), without a code change or a deploy. Every page, route
// and script reads the categories through this file (scripts/seed-sample-data.mjs, which cannot import TypeScript, reads the same
// table), never from a list of its own:
//   * loadCategories(db, opts)  the categories, in the public order (sort_order, then name: the six built-in ones keep their place and
//                               new ones follow) or alphabetically (opts.order "name": the admin's dropdown and GET /api/categories);
//   * findCategory(db, slug)    one ACTIVE category by its exact slug (an upload's category, a search's ?category=), or null;
//   * createCategory(...)       adds one: the name is checked (src/lib/categoryName.ts), the slug is made here from the name, and
//                               the database refuses the same name twice whatever the letter case (index service_categories_name_uq).
// A category is stored with its slug; service_datasets keeps the slug (category) and the row id (category_id) equal through migration
// 032's trigger. The names are plain text: every page that shows one inserts it as text (React, or textContent in the website's widgets).
// `aliases` are the extra words a visitor may type in the Service search box (matched by word prefix, never shown as results); the page
// gets them from GET /api/services/categories.
//
// On a database WITHOUT migration 032 (no service_categories table, PostgreSQL 42P01) the reads fall back to the six built-in
// categories below (the same six, with the same slugs, names and words, that 032 inserts), so this code runs before the migration is
// applied; adding a category answers NOT_SET_UP there.
import { audit } from "./portalAudit";
import { byCategoryName, cleanCategoryDescription, cleanCategoryName, duplicateCategoryMessage } from "./categoryName";

type Db = { query: (sql: string, params?: unknown[]) => Promise<{ rows: any[]; rowCount?: number | null }> };
type Pool = Db & { connect: () => Promise<Db & { release: () => void }> };

/** id is null only for a built-in category read on a database without migration 032. */
export type ServiceCategory = { id: number | null; slug: string; name: string; description: string; aliases: string[]; sortOrder: number };

/** The fallback for a database without migration 032. Not a second list to read: loadCategories and findCategory use it only then. */
export const BUILT_IN_CATEGORIES: readonly ServiceCategory[] = Object.freeze([
  { id: null, slug: "atl-labs", name: "ATL Labs", description: "", aliases: ["atl", "atal tinkering", "tinkering"], sortOrder: 10 },
  { id: null, slug: "robotics-labs", name: "Robotics Labs", description: "", aliases: ["robot", "robotics", "lab", "labs"], sortOrder: 20 },
  { id: null, slug: "stem-labs", name: "STEM Labs", description: "", aliases: ["stem", "science", "lab", "labs"], sortOrder: 30 },
  { id: null, slug: "3d-printing-facilities", name: "3D Printing Facilities", description: "", aliases: ["3d", "printing", "printer"], sortOrder: 40 },
  { id: null, slug: "robotics-training-centres", name: "Robotics Training Centres", description: "", aliases: ["robot", "training", "coaching"], sortOrder: 50 },
  { id: null, slug: "innovation-centres", name: "Innovation Centres", description: "", aliases: ["innovation"], sortOrder: 60 },
]);

export const CATEGORY_SLUG_MAX = 60; // = service_categories.slug varchar(60)
const SLUG = /^[a-z0-9]+(-[a-z0-9]+)*$/; // = service_categories_slug_ck
const code = (e: unknown) => (e as { code?: string } | null)?.code ?? "";
/** 42P01 = no such table: migration 032 has not been applied. */
export const missing032 = (e: unknown) => code(e) === "42P01";

/** Only the shape of a slug (lower-case letters and digits in words joined by single hyphens, up to 60). Whether it exists is the database's. */
export function isCategorySlug(raw: unknown): raw is string {
  return typeof raw === "string" && raw.length <= CATEGORY_SLUG_MAX && SLUG.test(raw);
}

/** The slug for a new category's name: lower-case, accents dropped, every run of other characters one "-", trimmed, at most 60. */
export function slugify(name: string): string {
  const s = name.normalize("NFKD").replace(/[\u0300-\u036f]/g, "").toLowerCase().replace(/[^a-z0-9]+/g, "-").replace(/^-+|-+$/g, "");
  return s.slice(0, CATEGORY_SLUG_MAX).replace(/-+$/, "") || "category"; // a name without a Latin letter or digit (e.g. only Telugu)
}

/** `base` with -2, -3 ... until it is not in `taken` (still at most 60 characters). */
export function freeSlug(base: string, taken: Set<string>): string {
  let slug = base;
  for (let i = 2; taken.has(slug); i++) slug = `${base.slice(0, CATEGORY_SLUG_MAX - String(i).length - 1).replace(/-+$/, "")}-${i}`;
  return slug;
}

const COLS = "id, slug, name, description, aliases, sort_order";
const toCategory = (r: any): ServiceCategory => ({
  id: Number(r.id), slug: String(r.slug), name: String(r.name), description: String(r.description ?? ""),
  aliases: Array.isArray(r.aliases) ? r.aliases.map(String) : [], sortOrder: Number(r.sort_order),
});
const copy = (c: ServiceCategory): ServiceCategory => ({ ...c, aliases: [...c.aliases] });

/**
 * The categories. `activeOnly` leaves out a category that is switched off (is_active; nothing switches one off yet). `order`: "public"
 * (default) = sort_order, then name; "name" = alphabetical, ignoring letter case.
 */
export async function loadCategories(db: Db, opts: { activeOnly?: boolean; order?: "public" | "name" } = {}): Promise<ServiceCategory[]> {
  let list: ServiceCategory[];
  try {
    const { rows } = await db.query(`SELECT ${COLS} FROM service_categories${opts.activeOnly ? " WHERE is_active" : ""} ORDER BY sort_order, lower(name), id`);
    list = rows.map(toCategory);
  } catch (e) {
    if (!missing032(e)) throw e;
    list = BUILT_IN_CATEGORIES.map(copy);
  }
  return opts.order === "name" ? list.sort(byCategoryName) : list;
}

/** One active category by its EXACT slug, or null. Nothing is trimmed, lower-cased or guessed; a malformed value never reaches SQL. */
export async function findCategory(db: Db, raw: unknown): Promise<ServiceCategory | null> {
  if (!isCategorySlug(raw)) return null;
  try {
    const { rows } = await db.query(`SELECT ${COLS} FROM service_categories WHERE slug = $1 AND is_active`, [raw]);
    return rows[0] ? toCategory(rows[0]) : null;
  } catch (e) {
    if (!missing032(e)) throw e;
    const c = BUILT_IN_CATEGORIES.find((x) => x.slug === raw);
    return c ? copy(c) : null;
  }
}

export type CategoryFail = { ok: false; status: number; error: string; message: string };
const fail = (status: number, error: string, message: string): CategoryFail => ({ ok: false, status, error, message });
const constraintOf = (e: unknown) => {
  const x = e as { constraint?: unknown; message?: unknown } | null;
  return typeof x?.constraint === "string" ? x.constraint : String(x?.message ?? "");
};

/**
 * Adds one category at the end of the public order (sort_order after the existing ones), made by `admin` (created_by), with one Audit
 * Log row (skipped on a database without the audit log, migration 030). Answers:
 *   400 VALIDATION_FAILED  the name or description breaks the rules (src/lib/categoryName.ts);
 *   403 FORBIDDEN          the account is not an administrator (the route checked already; checked again here, in the transaction);
 *   409 DUPLICATE          a category of that name exists (any letter case): the database's unique index refused it;
 *   503 NOT_SET_UP         no service_categories table (migration 032 not applied). The route words it (src/lib/schemaGap.ts).
 * Creators are serialised with a table lock that readers and uploads never wait for (SHARE ROW EXCLUSIVE conflicts only with writers
 * of the table itself), so the "-2, -3" slug is computed from every committed category.
 */
export async function createCategory(pool: Pool, admin: { id: number; name: string }, body: unknown):
  Promise<{ ok: true; category: ServiceCategory } | CategoryFail> {
  const b = (body && typeof body === "object" && !Array.isArray(body) ? body : {}) as { name?: unknown; description?: unknown };
  const nm = cleanCategoryName(b.name);
  if ("error" in nm) return fail(400, "VALIDATION_FAILED", nm.error);
  const ds = cleanCategoryDescription(b.description);
  if ("error" in ds) return fail(400, "VALIDATION_FAILED", ds.error);
  if (!Number.isSafeInteger(admin.id)) return fail(403, "FORBIDDEN", "You do not have access to this.");

  const c = await pool.connect();
  try {
    await c.query("BEGIN");
    try {
      await c.query("LOCK TABLE service_categories IN SHARE ROW EXCLUSIVE MODE");
    } catch (e) {
      await c.query("ROLLBACK").catch(() => undefined);
      if (missing032(e)) return fail(503, "NOT_SET_UP", "");
      throw e;
    }
    if (!(await c.query("SELECT 1 FROM users WHERE id = $1 AND role = 'admin'", [admin.id])).rows[0]) {
      await c.query("ROLLBACK");
      return fail(403, "FORBIDDEN", "You do not have access to this.");
    }
    const all = (await c.query("SELECT slug, sort_order FROM service_categories")).rows;
    const slug = freeSlug(slugify(nm.name), new Set(all.map((r) => String(r.slug))));
    const order = all.reduce((m, r) => Math.max(m, Number(r.sort_order)), 0) + 10;
    let row: any;
    try {
      row = (await c.query(
        `INSERT INTO service_categories (slug, name, description, sort_order, created_by) VALUES ($1, $2, $3, $4, $5) RETURNING ${COLS}`,
        [slug, nm.name, ds.description, order, admin.id])).rows[0];
    } catch (e) {
      await c.query("ROLLBACK").catch(() => undefined);
      if (code(e) !== "23505") throw e;
      if (!/service_categories_name_uq/.test(constraintOf(e))) return fail(409, "DUPLICATE", "Another category was added at the same time. Please try again.");
      // the name is taken: say which category has it, written as it is stored
      const same = (await c.query("SELECT name FROM service_categories WHERE lower(name) = lower($1)", [nm.name]).catch(() => ({ rows: [] as any[] }))).rows[0];
      return fail(409, "DUPLICATE", duplicateCategoryMessage(same ? String(same.name) : nm.name));
    }
    const category = toCategory(row);
    await audit(c, { actorId: admin.id, actorName: admin.name, role: "admin", action: "category_add", targetType: "category", targetId: category.id,
      meta: { slug: category.slug, name: category.name } }, true);
    await c.query("COMMIT");
    return { ok: true, category };
  } catch (e) {
    await c.query("ROLLBACK").catch(() => undefined);
    throw e;
  } finally {
    c.release();
  }
}
