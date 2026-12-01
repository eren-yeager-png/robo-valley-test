// SAMPLE data for the role portals, copied from the reference demo (robovalley-role-portals-demo.html). It is shown ONLY to the demo
// accounts the demo seed creates (e-mail at the reserved domain demo.robovalley.test) on a local or preview copy with demo data
// switched on (see samplesFor in src/lib/portals/access.ts). Real accounts never see it: they see the friendly empty states.
// Made-up names only. Every page that shows it says "Sample data".
//
// Cell mini-language (as in the demo): "~ok:Text" is a status pill (ok, warn, bad, info or plain), "!b:Label" an action button.

export type Inner =
  | { list: Array<[string, string]> }
  | { bars: Array<[string, number, string?]> }
  | { cols: Array<[string, number]>; color?: string };
export type Panel = { title: string } & Inner;
export type Block =
  | { k: "kpis"; items: Array<[string, string, string?]> }
  | { k: "table"; cols: string[]; rows: string[][]; caption: string }
  | { k: "panels"; panels: Panel[] }
  | { k: "actions"; items: string[] }
  | { k: "note"; text: string }
  | { k: "checks"; title: string; items: Array<[string, boolean]> };
/** home: the four summary cards and two panels of a role portal's Home (the Parent's Home is unchanged, so it has none). */
export type RoleSample = { home?: { kpis: Array<[string, string, string?]>; panels: [Panel, Panel] }; modules: Record<string, Block[]> };

const kpis = (...items: Array<[string, string, string?]>): Block => ({ k: "kpis", items });
const table = (caption: string, cols: string[], rows: string[][]): Block => ({ k: "table", caption, cols, rows });
const panels = (...p: Panel[]): Block => ({ k: "panels", panels: p });
const actions = (...items: string[]): Block => ({ k: "actions", items });
const note = (text: string): Block => ({ k: "note", text });
const list = (title: string, l: Array<[string, string]>): Panel => ({ title, list: l });
const bars = (title: string, b: Array<[string, number, string?]>): Panel => ({ title, bars: b });
const cols = (title: string, c: Array<[string, number]>, color?: string): Panel => ({ title, cols: c, color });

export const SAMPLES: Record<string, RoleSample> = {
  TC: {
    home: { kpis: [["3", "My classes"], ["96", "Students"], ["12", "Active projects"], ["4", "Kits low in stock"]],
      panels: [cols("Class progress this month", [["8A", 60], ["8B", 45], ["9A", 78], ["9B", 70]]),
        list("Needs attention", [["Grade 8B · Line follower", "~warn:3 stuck"], ["Arduino Uno kits", "~warn:2 left"], ["District robotics meet", "~ok:Entry open"], ["Mentor session Fri", "~ok:Booked"]])] },
    modules: {
      classes: [table("My classes", ["Class", "Students", "Active projects", "Average progress", ""], [["Grade 8A", "32", "4", "60%", "!b:Open"], ["Grade 8B", "31", "3", "45%", "!b:Open"], ["Grade 9A", "33", "5", "78%", "!b:Open"]])],
      kits: [actions("+ Add kit"), table("Lab kits", ["Kit", "In stock", "In use", "Status"], [["Arduino Uno starter", "2", "18", "~warn:Low"], ["Sensor kit", "12", "6", "~ok:OK"], ["Rover chassis", "4", "4", "~ok:OK"], ["Servo pack", "1", "9", "~warn:Low"]])],
      lessons: [table("Lesson plans", ["Lesson", "Grade", "Kit needed", "Time", "Match", ""], [["Blink & traffic lights", "6–8", "Arduino Uno starter", "40 min", "~ok:You have it", "!b:Run"], ["Soil moisture alarm", "8–9", "Sensor kit", "2 × 40 min", "~ok:You have it", "!b:Run"], ["Mini weeding rover", "9–10", "Rover chassis", "4 × 40 min", "~warn:Short 2 kits", "!b:Run"]])],
      mentors: [table("Mentors and trainers", ["Name", "Type", "Subjects", "Next slot", ""], [["Ravi Kumar", "Mentor", "Electronics", "Fri 5 pm", "!b:Request"], ["Sneha Reddy", "Trainer", "Drones", "Sat 11 am", "!b:Request"]])],
      training: [table("Teacher training", ["Course", "Hours", "Status", "Certificate"], [["Arduino for teachers", "6", "~ok:Completed", "!b:PDF"], ["Running a robotics club", "4", "~info:In progress", "—"], ["AI in the classroom", "8", "~warn:Not started", "—"]])],
      competitions: [table("Competitions", ["Competition", "Date", "Your teams", ""], [["District Robotics Meet", "12 Jan 2027", "—", "!b:Enter team"], ["Smart Farm Hackathon", "5 Dec 2026", "Team Krishi Rover", "~ok:Entered"]])],
    },
  },
  SA: {
    home: { kpis: [["ZP High School, Guntur", "Your school"], ["14 / 18", "Teachers joined"], ["412", "Students joined"], ["71%", "Lab use this month"]],
      panels: [bars("Participation by grade", [["Grade 6", 52, "52%"], ["Grade 7", 61, "61%"], ["Grade 8", 74, "74%"], ["Grade 9", 80, "80%"], ["Grade 10", 38, "38%"]]),
        list("To do", [["4 teachers have not accepted invites", "~warn:Remind"], ["November report ready to share", "~ok:Share"], ["Sahyadri Foundation offers 10 kits", "~info:Review"]])] },
    modules: {
      invite: [kpis(["Registered", "ZP High School, Guntur"], ["18", "Teachers invited"], ["430", "Students invited"]), actions("Upload CSV of teachers", "Upload CSV of students", "Resend pending invites"),
        table("Invitations", ["Name", "Role", "Status"], [["Anita Sharma", "Teacher", "~ok:Joined"], ["B. Prasad", "Teacher", "~warn:Invited"], ["Grade 9A (33)", "Students", "~ok:31 joined"]])],
      people: [table("Teachers and students", ["Group", "Count", "Active this month"], [["Teachers", "14", "12"], ["Grade 6–8 students", "236", "188"], ["Grade 9–10 students", "176", "131"]])],
      labs: [kpis(["71%", "Lab use"], ["74%", "Participation"], ["5", "Competition results"], ["3", "Certificates this month"]), panels(cols("Lab hours by week", [["W1", 18], ["W2", 22], ["W3", 25], ["W4", 30]]))],
      partners: [table("Partners and sponsors", ["Partner", "Type", "Offer", ""], [["Sahyadri Foundation", "CSR sponsor", "10 starter kits", "!b:Accept"], ["MakerSkills Academy", "Trainer", "Drone workshop", "!b:Talk"], ["Shakti Kits", "Kit supplier", "School discount", "!b:Talk"]])],
      school: [panels(list("ZP High School, Guntur", [["District Robotics Meet · 2nd place", "~ok:Oct 2026"], ["Best Agri idea · Agri-Bots club", "~ok:Sep 2026"], ["412 students on RoboValley", "~info:Live"]])), actions("Preview public profile")],
      reports: [table("Progress reports", ["Report", "Period", "Audience", ""], [["Monthly progress", "Nov 2026", "Parents", "!b:Share"], ["Lab use summary", "Nov 2026", "Management", "!b:Share"]])],
    },
  },
  MG: {
    home: { kpis: [["38", "Schools"], ["3", "Districts"], ["64%", "Average lab use"], ["7", "Idle labs"]],
      panels: [bars("Lab use by district", [["Guntur", 72, "72%"], ["Krishna", 61, "61%"], ["Prakasam", 48, "48%"]]),
        list("Idle labs to follow up", [["ZPHS Ongole · no trained teacher", "~bad:42 days"], ["MPUPS Tenali · kits faulty", "~warn:21 days"], ["ZPHS Chirala · timetable clash", "~warn:14 days"]])] },
    modules: {
      schools: [table("Schools", ["School", "District", "Students", "Lab use", "Status"], [["ZPHS Guntur", "Guntur", "412", "71%", "~ok:Active"], ["KV Vijayawada", "Krishna", "380", "66%", "~ok:Active"], ["ZPHS Ongole", "Prakasam", "290", "0%", "~bad:Idle"], ["MPUPS Tenali", "Guntur", "150", "12%", "~warn:Low"], ["ZPHS Chirala", "Prakasam", "210", "8%", "~warn:Low"]])],
      labs: [table("Idle labs", ["School", "Idle for", "Reason", ""], [["ZPHS Ongole", "42 days", "No trained teacher", "!b:Assign trainer"], ["MPUPS Tenali", "21 days", "Kits faulty", "!b:Report to supplier"], ["ZPHS Chirala", "14 days", "Timetable clash", "!b:Follow up"]])],
      programmes: [table("Programme partners and CSR", ["Partner", "Type", "Schools", "Status"], [["Sahyadri Foundation", "CSR", "6", "~ok:Active"], ["MakerSkills Academy", "Training", "11", "~ok:Active"], ["Nexa Robotics", "Industry", "3", "~info:New"]])],
      reports: [table("Reports", ["Report", "Period", ""], [["District participation", "Nov 2026", "!b:PDF"], ["Lab use by school", "Nov 2026", "!b:PDF"]])],
    },
  },
  // Phase 5: only the Parent's added modules (the Family portal's home and earlier sections are unchanged)
};
