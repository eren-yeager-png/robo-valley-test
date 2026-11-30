// After a Find a Service category is added (POST /api/categories): the admin pages that list the categories are marked for
// revalidation (next/cache revalidatePath, which a route handler may call: the page is rebuilt on its next visit). These pages read the
// session cookie, so they are rendered for every request anyway; marking them keeps it so if one is ever cached. The PUBLIC list
// (GET /api/services/categories) is not a Next.js cache entry: the website's shared cache keeps it for up to a minute
// (src/lib/serviceCache.ts), so a new category appears in Find a Service within about a minute.
import { revalidatePath } from "next/cache";

export const CATEGORY_PAGES = ["/admin/upload", "/admin/categories", "/admin/datasets", "/admin/reports", "/admin/dashboard"] as const;

/** Never throws: the category is already saved, so a failure here must not turn the answer into an error. */
export function revalidateCategoryPages(revalidate: (path: string) => void = revalidatePath): void {
  const failed: string[] = [];
  for (const path of CATEGORY_PAGES) {
    try { revalidate(path); } catch { failed.push(path); } // e.g. called outside a Next.js request (a script)
  }
  if (failed.length) console.error(`categories: could not mark ${failed.join(", ")} for revalidation`);
}
