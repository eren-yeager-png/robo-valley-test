import { firstNameOf, type CurrentUser } from "./currentUser";
import { reviewerOf } from "./moderators";
import { ROLES } from "./roles";
import { MY_CONTRIBUTIONS } from "./memberNav";
import { ROUTE_PATH } from "./contributeRouting";

type Db = { query: (sql: string, params?: unknown[]) => Promise<{ rows: Array<Record<string, unknown>> }> };

/**
 * What the shared header account menu (public/rv-header-menu.js) draws for the signed-in person: the menu role, the first name, the
 * full display name (the avatar's tooltip and the button's label), the avatar's letter, the stakeholder label (members only), the one
 * count that role's menu shows and, for members, where "My contributions" and "Contribute" go. No email and no id are ever sent.
 * Display only: every admin and moderation page and API checks the role again on the server.
 */
export type MenuRole = "member" | "moderator" | "admin";
export type MenuCounts = { myContributions: number } | { reviewQueue: number };
/** App paths (the same constants the Member portal's sidebar and the contribute buttons use), so the dropdown can never differ. */
export type MenuLinks = { myContributions: string; contribute: string };
export type MenuAnswer =
  | { authenticated: false }
  | {
      authenticated: true; role: MenuRole; firstName: string; name: string; initial: string | null; stakeholder: string | null;
      counts: MenuCounts | null; links?: MenuLinks;
    };

export const MEMBER_LINKS: MenuLinks = { myContributions: MY_CONTRIBUTIONS.href, contribute: ROUTE_PATH };

/**
 * The avatar's letter: the first letter of the display name, upper case ("Pilla Yasaswini" -> P, "ravi" -> R); spaces, digits and
 * symbols in front are skipped ("  @ravi" -> R). No letter in the name: the first letter of the email address. None at all: null (the
 * menu then shows the old person icon). A letter of any script counts, and keeps its accents ("Élodie" -> É).
 */
export function initialOf(fullName: unknown, email: unknown): string | null {
  for (const source of [fullName, typeof email === "string" ? email.split("@")[0] : ""]) {
    if (typeof source !== "string") continue;
    const letter = source.normalize("NFC").match(/\p{L}\p{M}*/u)?.[0];
    if (letter) return letter.toLocaleUpperCase("en-IN");
  }
  return null;
}

const missing = (e: unknown) => ["42P01", "42703"].includes((e as { code?: string })?.code ?? "");

/** The number next to "My contributions" (every item the My Contributions page lists) or "Review queue" (the "Pending review" tile on /moderation). */
async function countsFor(db: Db, role: MenuRole, userId: number): Promise<MenuCounts | null> {
  try {
    if (role === "member") {
      // My Contributions lists the ideas sent with the new workflow AND what was sent with the current form: count both
      const form = Number((await db.query("SELECT count(*)::int AS n FROM contributions WHERE user_id = $1", [userId])).rows[0]?.n ?? 0);
      let ideas = 0;
      try {
        ideas = Number((await db.query("SELECT count(*)::int AS n FROM cw_contributions WHERE user_id = $1", [userId])).rows[0]?.n ?? 0);
      } catch (e) {
        if (!missing(e)) throw e; // a database without the workflow (before migration 027): only the current form's items
      }
      return { myContributions: form + ideas };
    }
    const r = await db.query("SELECT count(*)::int AS n FROM contributions WHERE status = 'pending_review' AND NOT is_demo");
    return { reviewQueue: Number(r.rows[0]?.n ?? 0) };
  } catch {
    console.error("header menu: the count could not be read"); // the menu is then shown without its badge
    return null;
  }
}

/** `user` comes from getCurrentUser() (signed cookie verified, account re-read). The role is read from the database here too. */
export async function headerMenuFor(db: Db, user: CurrentUser | null): Promise<MenuAnswer> {
  if (!user) return { authenticated: false };
  const id = Number(user.id);
  const role: MenuRole = user.role === "admin" ? "admin" : (await reviewerOf(db as never, id)).ok ? "moderator" : "member";
  const firstName = firstNameOf(user.fullName) ?? "";
  const name = typeof user.fullName === "string" ? user.fullName.trim().replace(/\s+/g, " ").slice(0, 150) : "";
  const stakeholder = role === "member" ? (ROLES.find((r) => r[0] === user.role)?.[1] ?? null) : null;
  return {
    authenticated: true, role, firstName, name, initial: initialOf(user.fullName, user.email), stakeholder,
    counts: await countsFor(db, role, id), ...(role === "member" ? { links: MEMBER_LINKS } : {}),
  };
}
