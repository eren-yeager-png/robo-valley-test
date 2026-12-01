// The role portals' modules (the sidebar items after Home), one list per role, as in the reference demo
// (docs: robovalley-role-portals-demo.html). Adding a module to a role is a change HERE, not a new page: src/lib/dashboardConfig.ts
// reads these lists, the sidebar is built from them, and every module page is the one generic page in src/app/dashboard/_portals.
//
// Slugs: where the demo's module is the same page an earlier version of the role's dashboard had, the earlier slug is kept, so every
// old /dashboard/<slug> address still opens (now with the demo's label). An earlier slug with no page of its own any more is an ALIAS
// and redirects to the module that replaced it. Nothing that existed answers "not found".
//
// `needs` is for developers only (the records a module will read once its tables exist, see the PR's "proposed tables"); people never
// see it. `empty` is what a person sees while there is nothing to show yet: plain words, no table names.

export type PortalModule = { slug: string; label: string; description: string; empty: string; needs: string };
export type RolePortal = {
  modules: PortalModule[];
  /** "What you get" on Home: the role's value lines (roleValue.ts) in order, each opening one of the modules above. */
  getsTarget: string[];
  /** Headline tile labels on Home (the four summary cards). */
  tiles: string[];
  /** Earlier slugs that now open another module. */
  aliases?: Record<string, string>;
};

const m = (slug: string, label: string, description: string, empty: string, needs: string): PortalModule => ({ slug, label, description, empty, needs });

export const ROLE_PORTALS: Record<string, RolePortal> = {
  // ---- Phase 1: School portal -------------------------------------------------------------------------------------------------
  TC: {
    modules: [
      m("classes", "My classes", "Your classes and students only.", "Your classes will appear here once your school's classes are connected to RoboValley.", "classes and class_members scoped to the teacher (proposed)"),
      m("kits", "Lab kits", "Add your lab's kits so lessons match what you have.", "Your lab's kits will appear here once you add them.", "school_kits (migration 034 in the Student session) with a teacher-to-school link"),
      m("lessons", "Lesson plans", "Lesson plans matched to your lab's kits.", "Lesson plans that match your kits will appear here soon.", "lessons and lesson_kit_requirements (proposed)"),
      m("mentors", "Mentors & trainers", "Mentors and trainers who support your classes.", "Mentors and trainers who can support your classes will appear here soon.", "mentor availability and requests (proposed)"),
      m("training", "Teacher training", "Training with certificates.", "Teacher training courses will appear here soon.", "courses and enrolments (proposed)"),
      m("competitions", "Competitions", "Enter student teams in a few clicks.", "Competitions you can enter your teams in will appear here soon.", "competitions and competition_entries (migration 034 in the Student session) with team entry by a teacher"),
    ],
    getsTarget: ["lessons", "mentors", "training", "competitions"],
    tiles: ["My classes", "Students", "Active projects", "Kits low in stock"],
    aliases: { teams: "classes" },
  },
  SA: {
    modules: [
      m("invite", "Register & invite", "Register your school and invite teachers and students in bulk.", "Once your school is registered you can invite teachers and students here.", "schools, school_admins and bulk invites (proposed)"),
      m("people", "Teachers & students", "Everyone in your school.", "The teachers and students of your school will appear here once they join.", "school_members restricted to the school (proposed)"),
      m("labs", "Lab use & results", "Lab use, participation and results on one page.", "Lab use and results will appear here once your lab is connected.", "lab_sessions and participation aggregates (proposed)"),
      m("partners", "Partners & sponsors", "Partners, trainers and sponsors for your school.", "Offers from partners, trainers and sponsors will appear here.", "partner_offers (proposed)"),
      m("school", "School profile", "A public profile that shows your achievements.", "Your school's profile and achievements will appear here once the school is registered.", "schools with UDISE verification (proposed)"),
      m("reports", "Progress reports", "Share results with parents and management.", "Progress reports will appear here once there is activity to report.", "report generation over school aggregates (proposed)"),
    ],
    getsTarget: ["invite", "labs", "partners", "school"],
    tiles: ["Your school", "Teachers joined", "Students joined", "Lab use this month"],
  },
  MG: {
    modules: [
      m("schools", "Schools & districts", "School-wise and district-wise dashboards.", "The schools you oversee will appear here once they are assigned to you.", "school_assignments for officials (proposed)"),
      m("labs", "Idle labs", "Which labs are idle and why.", "Labs that need attention will appear here.", "lab_usage with scope enforcement (proposed)"),
      m("programmes", "Programme partners & CSR", "All partners and CSR in one place.", "Programme partners and CSR support will appear here.", "programmes and partners (proposed)"),
      m("reports", "Reports", "Download district reports.", "District reports will appear here once there is data to report.", "report generation over the assigned scope (proposed)"),
    ],
    getsTarget: ["schools", "labs", "programmes"],
    tiles: ["Schools", "Districts", "Average lab use", "Idle labs"],
    aliases: { districts: "schools" },
  },
  // ---- Phase 2: Expert portal -------------------------------------------------------------------------------------------------
  ME: {
    modules: [
      m("requests", "Requests", "Requests matched to your subjects.", "Requests from learners in your subjects will appear here.", "mentor_requests (proposed)"),
      m("availability", "My slots & limits", "Your own slots and limits.", "Set your free hours in your profile; your slots will appear here.", "mentor_availability (proposed)"),
      m("sessions", "Sessions", "Past and upcoming sessions.", "Your sessions will appear here once a learner books one.", "mentoring_sessions (proposed)"),
      m("learners", "My learners", "Only learners assigned to you.", "Learners assigned to you will appear here.", "student_mentors (migration 034 in the Student session), read from the mentor's side"),
      m("feedback", "Recognition & ratings", "Mentor recognition and ratings.", "Ratings from your sessions will appear here.", "session_ratings (proposed)"),
    ],
    getsTarget: ["requests", "availability", "feedback"],
    tiles: ["My learners", "Sessions this week", "Rating", "New requests"],
  },
  TR: {
    modules: [
      m("courses", "My courses", "Schools and learners discover your courses.", "Courses you list will appear here.", "courses, schedules and fees (proposed)"),
      m("enquiries", "School enquiries", "Answer school enquiries.", "Enquiries from schools will appear here.", "enquiries limited to the trainer (proposed)"),
      m("demand", "Demand by district & subject", "Where your courses are needed.", "Demand for your subjects will appear here once schools start asking.", "privacy-safe demand aggregates (proposed)"),
      m("ratings", "Ratings", "Ratings that build trust.", "Ratings from your learners will appear here.", "course_ratings (proposed)"),
    ],
    getsTarget: ["courses", "demand", "ratings"],
    tiles: ["Courses listed", "Open enquiries", "Learners trained", "Rating"],
  },
};

/** The module of a role for a slug, or null. */
export function portalModuleOf(role: unknown, slug: string): PortalModule | null {
  const r = String(role);
  return ROLE_PORTALS[r]?.modules.find((x) => x.slug === slug) ?? null;
}

/** The module an earlier slug now opens for that role, or null. */
export const aliasOf = (role: unknown, slug: string): string | null => ROLE_PORTALS[String(role)]?.aliases?.[slug] ?? null;
