// The server side of GET /contribute (src/app/contribute/route.ts): who is asking, and the address to redirect them to. The role
// comes from the signed session and the database, never from the browser (src/lib/contributeRouting.ts has the rules). Separate from
// the route file so the tests can give it a made-up database and person.
import { reviewerOf } from "./moderators";
import { reviewerSectors } from "./reviewerSectors";
import { contributeDestination, readContributeContext, type ContributeRole, type FormConfig } from "./contributeRouting";
import { contributeReturnPath, contributionPagePaths, siteUrl, workflowFormPath } from "./session";

type Db = { query: (sql: string, params?: unknown[]) => Promise<{ rows: any[] }> };

/** The role this person contributes as: users.role 'admin' is an administrator, the moderator flag a moderator (reviewerOf). */
export async function contributeRole(db: Db, user: { id: string; role: string } | null): Promise<ContributeRole> {
  if (!user) return "signed-out";
  if (user.role === "admin") return "admin";
  const r = await reviewerOf(db, Number(user.id)); // never throws: a database problem means "not a reviewer"
  return r.ok && r.isAdmin ? "admin" : r.ok && r.isModerator ? "moderator" : "member";
}

/** A numeric ?sector_id= as its slug ("" when unknown, or on a database without migration 012). */
export async function sectorSlugById(db: Db, id: number): Promise<string> {
  try {
    const slug = (await db.query("SELECT slug FROM sectors WHERE id = $1", [id])).rows[0]?.slug;
    return typeof slug === "string" ? slug : "";
  } catch { return ""; }
}

/** The website's form pages a member may be sent to: the same pages the sign-in page accepts for ?returnTo=. */
export function formConfig(env: NodeJS.ProcessEnv = process.env): FormConfig {
  const site = siteUrl(env);
  return { site, formPaths: [contributeReturnPath(env), workflowFormPath(env), ...contributionPagePaths(env)], defaultForm: site.replace(/\/+$/, "") + contributeReturnPath(env) };
}

/** Where GET /contribute?<the button's context> sends this person. */
export async function contributeRedirect(url: string, db: Db, user: { id: string; role: string } | null, env: NodeJS.ProcessEnv = process.env): Promise<{ role: ContributeRole; location: string }> {
  const ctx = readContributeContext(new URL(url).searchParams);
  if (!ctx.sector && ctx.sectorId) ctx.sector = await sectorSlugById(db, ctx.sectorId);
  const role = await contributeRole(db, user);
  // a moderator's assigned sectors (migration 030; null = every sector): a sector outside them is not preselected
  const allowed = role === "moderator" && user ? await reviewerSectors(db, Number(user.id), false).catch(() => null) : null;
  return { role, location: contributeDestination(role, ctx, formConfig(env), allowed) };
}
