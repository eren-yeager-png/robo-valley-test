// The rules for a Find a Service category's NAME and description, shared by the server (POST /api/categories, which decides) and the
// "+ Add Category" dialog on Upload Files (which only gives instant feedback with the same words). No database and no imports here, so
// the browser can load it. The list of categories itself lives in the service_categories table (src/lib/serviceCategories.ts).
export const CATEGORY_NAME_MIN = 2;
export const CATEGORY_NAME_MAX = 60; // = service_categories.name (varchar(60) and service_categories_name_ck, migration 032)
export const CATEGORY_DESCRIPTION_MAX = 500; // = service_categories.description varchar(500)

/**
 * A category name as it is stored: spaces collapsed (a line break or tab counts as a space) and trimmed, 2 to 60 characters, with a
 * letter or digit, no other control characters and no < or >. The database checks the length and the trimming again
 * (service_categories_name_ck) and refuses the same name twice whatever the letter case (service_categories_name_uq).
 */
export function cleanCategoryName(v: unknown): { name: string } | { error: string } {
  if (typeof v !== "string") return { error: "Enter a category name." };
  const name = v.normalize("NFC").replace(/\s+/g, " ").trim();
  if (!name) return { error: "Enter a category name." };
  if (/[\u0000-\u001F\u007F-\u009F]/.test(name)) return { error: "The category name cannot contain control characters." };
  const n = [...name].length;
  if (n < CATEGORY_NAME_MIN) return { error: `The category name needs at least ${CATEGORY_NAME_MIN} characters.` };
  if (n > CATEGORY_NAME_MAX) return { error: `The category name can have at most ${CATEGORY_NAME_MAX} characters.` };
  if (!/[\p{L}\p{N}]/u.test(name) || /[<>]/.test(name)) return { error: "The category name needs a letter or number and cannot contain < or >." };
  return { name };
}

/** The optional description: trimmed, up to 500 characters, line breaks allowed, no other control characters. */
export function cleanCategoryDescription(v: unknown): { description: string } | { error: string } {
  if (v === undefined || v === null) return { description: "" };
  if (typeof v !== "string") return { error: "The description must be text." };
  const description = v.normalize("NFC").replace(/\r\n?/g, "\n").trim();
  if (/[\u0000-\u0008\u000B\u000C\u000E-\u001F\u007F-\u009F]/.test(description)) return { error: "The description cannot contain control characters." };
  if ([...description].length > CATEGORY_DESCRIPTION_MAX) return { error: `The description can have at most ${CATEGORY_DESCRIPTION_MAX} characters.` };
  return { description };
}

/** What makes two names "the same": the cleaned name, ignoring letter case (the database's index is on lower(name)). */
export const categoryNameKey = (name: string): string => name.normalize("NFC").replace(/\s+/g, " ").trim().toLowerCase();

/** The category in `list` that already has this name (any letter case), or null. An early answer only: the database's index decides. */
export const sameNameIn = <T extends { name: string }>(list: readonly T[], name: string): T | null =>
  list.find((c) => categoryNameKey(c.name) === categoryNameKey(name)) ?? null;

/** The message for a name that is taken; `existing` is the name as it is stored. */
export const duplicateCategoryMessage = (existing: string): string => `A category named "${existing}" already exists.`;

/** Alphabetical by name, ignoring letter case (the admin's category lists: the Upload Files dropdown and GET /api/categories). */
export const byCategoryName = (a: { name: string; slug: string }, b: { name: string; slug: string }): number =>
  a.name.localeCompare(b.name, "en", { sensitivity: "base" }) || a.slug.localeCompare(b.slug);
