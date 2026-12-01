// ONE role -> portal map for the whole app: which portal each role gets, which roles are checked by an administrator before they see
// student or school data, and where a person lands after signing in. Pure data, shared by the server, the pages and the tests.
//
// | Portal      | Roles                                                                                        |
// | Learner     | Student (ST): still the Student Dashboard of its own session, unchanged here (phase 6)       |
// | Family      | Parent / guardian (PA)                                                                       |
// | School      | Teacher / lab in-charge (TC), School administrator (SA), Management / education official (MG) |
// | Expert      | Mentor / subject expert (ME), Trainer / course provider (TR)                                 |
// | Provider    | Artisan / traditional artist (AR), Kit maker / supplier (KS), 3D printing / fabrication (FS) |
// | Partner     | CSR sponsor (SP), College / industry partner (IP)                                            |
// | Staff       | Moderator, Admin: their existing portals and landings, unchanged                             |
// "Contributor" is not a stored role: a contributor is a member of any of the 12 roles, and their contribution pages (Sectors, My
// Contributions, Contribute, Notifications, Profile & settings) are the shared modules every Member portal keeps.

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

/** The roles whose whole dashboard is the new role portal (phases 1-4). */
export const NEW_PORTAL_ROLES = ["TC", "SA", "MG", "ME", "TR", "AR", "KS", "FS", "SP", "IP"] as const; // the roles built so far (phases 1-4 add the rest)
export const isNewPortalRole = (role: unknown) => (NEW_PORTAL_ROLES as readonly string[]).includes(String(role));

/**
 * Roles whose Member portal gets the new portal pieces: the shared "Contribute" item, "View website" in the header and the role
 * switcher. The Student is NOT here until phase 6 (the Student Dashboard is built in another session and must stay exactly as it is).
 */
export const PORTAL_SHELL_ROLES = [...NEW_PORTAL_ROLES] as const; // the Parent joins in phase 5
export const hasPortalShell = (role: unknown) => (PORTAL_SHELL_ROLES as readonly string[]).includes(String(role));

/** Where the dashboard of a portal role lives. */
export const PORTAL_HOME = "/dashboard";

/**
 * Where a person lands after a successful sign-in, by their main role: a portal role goes to its portal. Everyone else returns null
 * and keeps today's landing: Student (until phase 6), Admin (the website), Moderator (decided earlier, reviewerLanding).
 */
export function portalLanding(role: unknown): string | null {
  return hasPortalShell(role) ? PORTAL_HOME : null;
}
