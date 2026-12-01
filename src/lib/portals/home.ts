// "What you get" on a portal's Home: the lines of the role's "View value" (src/lib/roleValue.ts, the Join page's own text), each
// opening the EXISTING page it is about: a section the role's sidebar already has (src/lib/dashboardConfig.ts). null = shown as plain
// text, because no page for it exists. Nothing here makes a new page.
export const GETS_LINKS: Record<string, Array<string | null>> = {
  // phase 1: School portal
  TC: ["lessons", "mentors", "training", "competitions"],
  SA: ["people", "labs", "partners", "school"],
  MG: ["schools", "labs", "programmes"],
  // phase 2: Expert portal
  ME: ["requests", "availability", "feedback"],
  TR: ["courses", "demand", "ratings"],
  // phase 3: Provider portal
  AR: ["collaborations", "opportunities", null],
  KS: ["demand", "matches", "faults"],
  FS: ["bookings", "machines", "ratings"],
  // phase 4: Partner portal
  SP: ["needs", "outcomes", null],
  IP: ["talent", "problems", "collaborations"],
  // phase 6: Learner portal (the Student Dashboard's own sections, #102)
  ST: ["projects", "mentors", "competitions", "portfolio"],
};
