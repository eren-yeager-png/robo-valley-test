// Find a Service categories for the admin pages (the service_categories table, migration 032; src/lib/serviceCategories.ts).
//   GET   the ACTIVE categories, alphabetical by name (ignoring letter case): { success, categories: [{ id, slug, name, description }] }.
//         Administrators only, like every admin API (it holds nothing private, but the public list with live counts is
//         GET /api/services/categories). On a database without 032 it answers the six built-in categories (id null).
//   POST  { name, description? }: adds a category ("+ Add Category" on Upload Files). Administrators only, decided on the server by
//         requireAdmin: 401 when signed out (the convention of every admin API), 403 for every other account. The name is trimmed and
//         must have 2 to 60 characters; the slug is made from it here. 201 { success, category, message }; 400 VALIDATION_FAILED;
//         409 DUPLICATE (the database's unique index refused the name, whatever its letter case); 503 NOT_SET_UP without migration 032.
// Never cached (json() sends no-store).
import { requireAdmin } from "../../../lib/admin";
import { revalidateCategoryPages } from "../../../lib/categoryPages";
import { pool } from "../../../lib/db";
import { logDbError } from "../../../lib/dbError";
import { json, readJson } from "../../../lib/http";
import { notSetUpMessage } from "../../../lib/schemaGap";
import { createCategory, loadCategories } from "../../../lib/serviceCategories";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

const PASSWORD_FIRST = { success: false, error: "PASSWORD_CHANGE_REQUIRED", message: "Please choose your own password first." };

export async function GET(req: Request) {
  const auth = await requireAdmin(req);
  if (auth.response) return auth.response;
  if (auth.admin.mustChangePassword) return json(PASSWORD_FIRST, 403);
  try {
    const list = await loadCategories(pool as never, { activeOnly: true, order: "name" });
    return json({ success: true, categories: list.map(({ id, slug, name, description }) => ({ id, slug, name, description })) });
  } catch (e) {
    logDbError("categories", e);
    return json({ success: false, error: "SERVER_ERROR", message: "The categories could not be loaded. Please try again." }, 500);
  }
}

export async function POST(req: Request) {
  const auth = await requireAdmin(req);
  if (auth.response) return auth.response;
  if (auth.admin.mustChangePassword) return json(PASSWORD_FIRST, 403);
  const parsed = await readJson(req, 8192);
  if ("error" in parsed) return parsed.error;
  try {
    const r = await createCategory(pool as never, { id: Number(auth.admin.id), name: auth.admin.fullName }, parsed.body);
    if ("error" in r) {
      // plain words for the administrator; the migrations this database lacks go to the server log
      if (r.error === "NOT_SET_UP") return json({ success: false, error: "NOT_SET_UP", message: await notSetUpMessage(pool as never, "Categories are") }, 503);
      return json({ success: false, error: r.error, message: r.message }, r.status);
    }
    revalidateCategoryPages();
    const { id, slug, name, description } = r.category;
    return json({ success: true, category: { id, slug, name, description }, message: `Category '${name}' added` }, 201);
  } catch (e) {
    logDbError("categories: adding a category", e); // the SQLSTATE only: no names, ids or values in the log
    return json({ success: false, error: "SERVER_ERROR", message: "We could not add the category. Please try again." }, 500);
  }
}
