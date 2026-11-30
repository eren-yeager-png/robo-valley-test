import { preflight, withCors } from "../../../../lib/cors";
import { json } from "../../../../lib/http";
import { pool } from "../../../../lib/db";
import { enforceRateLimit } from "../../../../lib/apiRateLimit";
import { SERVICE_CACHE_CONTROL } from "../../../../lib/serviceCache";
import { listCategories } from "../../../../lib/serviceDatasets";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

const METHODS = "GET, OPTIONS";
export const OPTIONS = (req: Request) => preflight(req, METHODS);

/**
 * Public. Every active category (the service_categories table, so one an administrator added appears here too) in the public order:
 * sort_order, then name (the six built-in ones keep their order, new ones follow). Each with whether it has live data and how many
 * rows. `defaultSlug` is the first live one. Like search, a shared cache may keep the answer for a minute (lib/serviceCache.ts).
 */
export async function GET(req: Request) {
  const reply = (body: unknown, status: number) => withCors(req, json(body, status), METHODS);
  const limited = await enforceRateLimit(req, "categories");
  if (limited) return withCors(req, limited, METHODS);
  try {
    const categories = await listCategories(pool);
    return withCors(req, json({ success: true, categories, defaultSlug: categories.find((c) => c.active)?.slug ?? null }, 200, { "Cache-Control": SERVICE_CACHE_CONTROL }), METHODS);
  } catch {
    console.error("categories failed: server error");
    return reply({ success: false, error: "SERVER_ERROR", message: "Categories are not available right now. Please try again." }, 500);
  }
}
