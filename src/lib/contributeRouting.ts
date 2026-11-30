// Where a "contribute" button leads, decided in ONE place by the signed-in person's role. Every entry point (the website's
// "+ Contribution" button, the sector header button, the field buttons, "+ Suggest a field", and the same buttons in the app) links
// to the app's /contribute address (src/app/contribute/route.ts), which reads the session on the server and redirects:
//   administrator           -> Admin > Sector Forms, on the button's sector (and field) when it has one; "+ Suggest a field" opens
//                              the sector's Suggested fields tab
//   moderator (not admin)   -> Moderation, on the button's sector when it has one
//   member                  -> the website's contribute flow exactly as before: the form address the button carried (checked
//                              against the site and the known form pages), with the sector, field and way back filled in
//   signed out              -> sign in, then this same address again, which then routes by role
// Reviewers do not send contributions; the form's own "reviewers do not send contributions" message stays only as the fallback for
// someone who opens the form page directly. Pure (no Node or Next imports) so the route, the sign-in page and the tests share it.

export type ContributeRole = "admin" | "moderator" | "member" | "signed-out";

export type ContributeContext = {
  /** A sector slug, or "". */
  sector: string;
  /** A numeric sector_id still to be turned into its slug by the route (sectors.id, migration 012), or null. */
  sectorId: number | null;
  /** A field of the sector page (its id, a slug), or "". */
  field: string;
  /** One of the form's kinds ("Suggestion" for "+ Suggest a field"), or "". */
  kind: string;
  resourcePath: string;
  resourceUrl: string;
  returnTo: string;
  /** The website form address the button carried; checked again before it is used. */
  form: string;
};

export type FormConfig = { site: string; formPaths: string[]; defaultForm: string };

export const ROUTE_PATH = "/contribute";
const SLUG = /^[a-z0-9]+(-[a-z0-9]+)*$/;
const KINDS = ["New idea", "Modification", "Suggestion", "Enhancement of existing feature"]; // public/cw/js/lists.js KINDS
const MAX_URL = 2048;
const MAX_ROUTE = 6000;

const one = (p: URLSearchParams, ...names: string[]) => {
  for (const n of names) { const v = p.get(n); if (v !== null && v !== "") return v; }
  return "";
};
const slug = (v: string, max: number) => (v.length <= max && SLUG.test(v) ? v : "");
/** An http(s) address without credentials, at most 2048 characters; anything else is dropped. */
function webUrl(v: string): string {
  if (!v || v.length > MAX_URL) return "";
  try {
    const u = new URL(v);
    return (u.protocol === "https:" || u.protocol === "http:") && !u.username && !u.password ? u.toString() : "";
  } catch { return ""; }
}

/** The context a button sent (?sector= or ?sector_id=, ?field= or ?field_id=, ?kind=, the resource and the way back, ?form=), cleaned. */
export function readContributeContext(p: URLSearchParams): ContributeContext {
  const rawSector = one(p, "sector", "sector_id").split(",")[0].trim().toLowerCase();
  const numeric = /^[1-9][0-9]{0,9}$/.test(rawSector) && p.get("sector") === null ? Number(rawSector) : null; // only ?sector_id=12
  const kind = one(p, "kind");
  return {
    sector: numeric ? "" : slug(rawSector, 60),
    sectorId: numeric && Number.isSafeInteger(numeric) ? numeric : null,
    field: slug(one(p, "field", "field_id").trim().toLowerCase(), 80),
    kind: KINDS.includes(kind) ? kind : "",
    resourcePath: one(p, "resource_path").replace(/[\u0000-\u001f\u007f]/g, " ").trim().slice(0, 300),
    resourceUrl: webUrl(one(p, "resource_url")),
    returnTo: webUrl(one(p, "return_to")),
    form: one(p, "form").slice(0, MAX_URL),
  };
}

/** This route's own address for the context (the sign-in page sends the person back here). Only cleaned values; canonical order. */
export function contributeRoutePath(ctx: ContributeContext): string {
  const q = new URLSearchParams();
  if (ctx.sector) q.set("sector", ctx.sector);
  else if (ctx.sectorId) q.set("sector_id", String(ctx.sectorId));
  if (ctx.field) q.set("field", ctx.field);
  if (ctx.kind) q.set("kind", ctx.kind);
  if (ctx.resourcePath) q.set("resource_path", ctx.resourcePath);
  if (ctx.form) q.set("form", ctx.form);
  for (const [k, v] of [["resource_url", ctx.resourceUrl], ["return_to", ctx.returnTo]] as const) {
    if (v && ROUTE_PATH.length + q.toString().length + k.length + encodeURIComponent(v).length + 3 <= MAX_ROUTE) q.set(k, v); // a very long address is dropped, the rest is kept
  }
  const s = q.toString();
  return s ? `${ROUTE_PATH}?${s}` : ROUTE_PATH;
}

/**
 * A "/contribute?..." address from the sign-in page's ?returnTo=, rebuilt from its cleaned context (so nothing else can ride along),
 * or null when it is not exactly this route.
 */
export function validateContributeRoute(raw: unknown): string | null {
  if (typeof raw !== "string" || raw.length > MAX_ROUTE * 2 || !/^\/contribute(\?|$)/.test(raw) || raw.includes("\\")) return null;
  let u: URL;
  try { u = new URL(raw, "https://app.invalid"); } catch { return null; }
  if (u.origin !== "https://app.invalid" || u.pathname !== ROUTE_PATH || u.hash) return null;
  return contributeRoutePath(readContributeContext(u.searchParams));
}

/** The website form to send a member to: the button's own form when it is a known form page of the configured site, else the default. */
export function memberForm(raw: string, cfg: FormConfig): URL {
  const fallback = new URL(cfg.defaultForm);
  if (!raw) return fallback;
  let site: URL, u: URL;
  try { site = new URL(cfg.site); u = new URL(raw); } catch { return fallback; }
  const path = u.pathname.endsWith("/") ? u.pathname : `${u.pathname}/`;
  const known = cfg.formPaths.map((p) => (p.endsWith("/") ? p : `${p}/`));
  if (u.origin !== site.origin || u.username || u.password || u.search || u.hash || !known.includes(path)) return fallback;
  return new URL(`${site.origin}${path}`);
}

/** Where to send this person. App pages are paths on this app; a member's form is a full website address. */
export function contributeDestination(role: ContributeRole, ctx: ContributeContext, cfg: FormConfig): string {
  if (role === "signed-out") return `/login?returnTo=${encodeURIComponent(contributeRoutePath(ctx))}`;
  if (role === "admin") {
    const q = new URLSearchParams();
    if (ctx.sector) {
      q.set("sector", ctx.sector);
      if (ctx.field) q.set("field", ctx.field);
      if (ctx.kind === "Suggestion") q.set("tab", "suggested");
    }
    const s = q.toString();
    return `/admin/sector-forms${s ? `?${s}` : ""}`;
  }
  if (role === "moderator") return `/admin/moderation${ctx.sector ? `?sector=${ctx.sector}` : ""}`;
  const u = memberForm(ctx.form, cfg);
  if (ctx.sector) u.searchParams.set("sector", ctx.sector);
  if (ctx.field) u.searchParams.set("field", ctx.field);
  if (ctx.kind) u.searchParams.set("kind", ctx.kind);
  if (ctx.resourcePath) u.searchParams.set("resource_path", ctx.resourcePath);
  if (ctx.resourceUrl) u.searchParams.set("resource_url", ctx.resourceUrl);
  if (ctx.returnTo) u.searchParams.set("return_to", ctx.returnTo);
  return u.toString();
}
