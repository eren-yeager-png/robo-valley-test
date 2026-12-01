// ONE role -> portal map for the whole app: which portal each role belongs to, which roles an administrator checks before they see
// student or school data, and where each role lands after signing in. Pure data, shared by the server, the pages and the tests.
//
// | Portal      | Roles                                                                                        |
// | Learner     | Student (ST): unchanged until phase 6 (after the Student Dashboard is merged)                |
// | Family      | Parent / guardian (PA)                                                                       |
// | School      | Teacher / lab in-charge (TC), School administrator (SA), Management / education official (MG) |
// | Expert      | Mentor / subject expert (ME), Trainer / course provider (TR)                                 |
// | Provider    | Artisan / traditional artist (AR), Kit maker / supplier (KS), 3D printing / fabrication (FS) |
// | Partner     | CSR sponsor (SP), College / industry partner (IP)                                            |
// | Staff       | Moderator, Admin: their existing portals and landings, unchanged                             |
// "Contributor" is not a stored role: a contributor is a member of any of the 12 roles, and their contribution pages (Sectors, My
// Contributions, Contribute, Notifications, Profile & settings) are the shared pages every Member portal keeps.
// The portals are the existing Member portal (src/app/dashboard): every role keeps its sidebar sections and pages exactly as they are;
// this map only adds the portal's pieces on top of them.

export type PortalKey = "learner" | "family" | "school" | "expert" | "provider" | "partner";

export const PORTALS: Record<PortalKey, { label: string; roles: string[] }> = {
  learner: { label: "Learner portal", roles: ["ST"] },
  family: { label: "Family portal", roles: ["PA"] },
  school: { label: "School portal", roles: ["TC", "SA", "MG"] },
  expert: { label: "Expert portal", roles: ["ME", "TR"] },
  provider: { label: "Provider portal", roles: ["AR", "KS", "FS"] },
  partner: { label: "Partner portal", roles: ["SP", "IP"] },
};

/** The portal a role belongs to, or null (admin, moderator, an unknown value). */
export function portalOf(role: unknown): PortalKey | null {
  for (const [k, p] of Object.entries(PORTALS) as Array<[PortalKey, { roles: string[] }]>) if (p.roles.includes(String(role))) return k;
  return null;
}

/** Roles an administrator checks before they can see student or school data (Role verification). */
export const SENSITIVE_ROLES = ["TC", "SA", "MG", "ME", "TR", "SP", "IP"] as const;
export const isSensitiveRole = (role: unknown) => (SENSITIVE_ROLES as readonly string[]).includes(String(role));

/** The roles whose portal adds "Your first month" and "What you get" to their Home, and checks Role verification (phases 1-4). */
export const NEW_PORTAL_ROLES = ["TC", "SA", "MG", "ME", "TR", "AR", "KS", "FS"] as const; // the roles built so far (phases 1-4 add the rest)
export const isNewPortalRole = (role: unknown) => (NEW_PORTAL_ROLES as readonly string[]).includes(String(role));

/**
 * Roles whose Member portal gets the portal's pieces: "View website" in the header, the portal's name over the sidebar, "Contribute"
 * after the shared items and the count beside My Contributions. Parent from phase 5; the Student in phase 6 (not in this PR).
 */
export const PORTAL_SHELL_ROLES = [...NEW_PORTAL_ROLES] as const; // the Parent joins in phase 5
export const hasPortalShell = (role: unknown) => (PORTAL_SHELL_ROLES as readonly string[]).includes(String(role));

/** Roles whose Home ends with "Your first month" and "What you get" (from the Join page's "View value"). */
export const HOME_EXTRAS_ROLES = [...NEW_PORTAL_ROLES] as const; // the Student joins in phase 6 (not in this PR)
export const hasHomeExtras = (role: unknown) => (HOME_EXTRAS_ROLES as readonly string[]).includes(String(role));

/** Where the dashboard of a portal role lives. */
export const PORTAL_HOME = "/dashboard";

/**
 * Where each role lands right after a successful sign-in, ONE line per role: "portal" = its dashboard (PORTAL_HOME), "website" =
 * the website (SITE_URL), as before. Administrators and moderators are not listed: they keep their landings (the website, and
 * /moderation through reviewerLanding). This is the only place to change a role's landing.
 */
export const AFTER_SIGN_IN: Record<string, "portal" | "website"> = {
  ST: "website", // unchanged until phase 6 (not in this PR)
  PA: "website", // phase 5: "portal"
  TC: "portal",
  SA: "portal",
  MG: "portal",
  ME: "portal",
  TR: "portal",
  AR: "portal",
  KS: "portal",
  FS: "portal",
  SP: "website",
  IP: "website",
};

/** PORTAL_HOME for a role that lands on its portal after signing in; null = keep the earlier landing (the caller decides). */
export function portalLanding(role: unknown): string | null {
  return Object.prototype.hasOwnProperty.call(AFTER_SIGN_IN, String(role)) && AFTER_SIGN_IN[String(role)] === "portal" ? PORTAL_HOME : null;
}
