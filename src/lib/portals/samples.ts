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
  ME: {
    home: { kpis: [["18", "My learners"], ["5", "Sessions this week"], ["4.8★", "Rating"], ["3", "New requests"]],
      panels: [list("Upcoming sessions", [["Mon 4 pm · Grade 9 drone club", "~ok:Online"], ["Wed 11 am · ITI Robotics lab", "~info:On-site"], ["Fri 5 pm · 1:1 with Ananya", "~ok:Online"]]),
        list("Requests matched to your subjects", [["Servo jitter in robotic arm · Electronics", "~warn:Reply"], ["Sensor calibration · Grade 8B", "~warn:Accept?"], ["PID for line follower", "~warn:Accept?"]])] },
    modules: {
      requests: [table("Requests", ["Request", "From", "Subject", "", ""], [["Servo jitter in robotic arm", "Ananya (Grade 9)", "Electronics", "!b:Accept", "!b:Decline"], ["Sensor calibration", "Grade 8B · Anita Sharma", "Sensors", "!b:Accept", "!b:Decline"], ["PID tuning", "Team Krishi Rover", "Control", "!b:Accept", "!b:Decline"]])],
      availability: [table("My slots", ["Day", "Time", "Mode"], [["Monday", "4–6 pm", "Online"], ["Wednesday", "11 am–1 pm", "On-site"], ["Friday", "5–6 pm", "Online"]]), kpis(["6", "Max sessions / week"], ["45 min", "Session length"], ["Grades 8–12", "Who can book"]), actions("+ Add slot")],
      sessions: [table("Sessions", ["When", "With", "Topic", "Status"], [["Mon 4 pm", "Grade 9 drone club", "Flight basics", "~info:Upcoming"], ["Fri 5 pm", "Ananya", "Line follower PID", "~info:Upcoming"], ["Last Fri", "Team Krishi Rover", "Motor drivers", "~ok:Done"]])],
      learners: [table("My learners", ["Learner", "School", "Sessions", "Progress"], [["Ananya R.", "ZPHS Guntur", "4", "62%"], ["Team Krishi Rover (4)", "ZPHS Guntur", "3", "35%"], ["Kavya M.", "KV Vijayawada", "2", "48%"]])],
      feedback: [kpis(["4.8★", "Average rating"], ["31", "Ratings"], ["Gold", "Mentor level"]), panels(list("Recent feedback", [["“Explained PID really simply”", "~ok:5★"], ["“Very patient”", "~ok:5★"], ["“Session started late”", "~warn:4★"]]))],
    },
  },
  TR: {
    home: { kpis: [["3", "Courses listed"], ["6", "Open enquiries"], ["142", "Learners trained"], ["4.7★", "Rating"]],
      panels: [bars("Demand for your subjects", [["Drones · Guntur", 34], ["Arduino · Krishna", 28], ["AI basics · Guntur", 19], ["3D design · Prakasam", 11]]),
        list("Latest school enquiries", [["ZPHS Guntur · 2-day drone workshop", "~warn:Quote"], ["KV Vijayawada · teacher training", "~warn:Quote"], ["Govt Poly · AI bootcamp", "~ok:Confirmed"]])] },
    modules: {
      courses: [actions("+ List a course"), table("My courses", ["Course", "Format", "Fee", "Enrolled", "Status"], [["2-day drone workshop", "On-site", "₹1,500", "64", "~ok:Live"], ["Arduino for teachers", "Online", "₹800", "42", "~ok:Live"], ["AI bootcamp", "Hybrid", "₹2,500", "36", "~info:Draft"]])],
      enquiries: [table("School enquiries", ["School", "Need", "Learners", ""], [["ZPHS Guntur", "Drone workshop", "40", "!b:Send quote"], ["KV Vijayawada", "Teacher training", "15", "!b:Send quote"]])],
      demand: [panels(bars("Requests in the last 30 days", [["Drones · Guntur", 34], ["Arduino · Krishna", 28], ["AI basics · Guntur", 19], ["3D design · Prakasam", 11], ["Coding · Krishna", 9]]))],
      ratings: [kpis(["4.7★", "Average"], ["58", "Ratings"], ["96%", "Would recommend"])],
    },
  },
  AR: {
    home: { kpis: [["Kondapalli toys", "Your craft"], ["2", "Maker teams"], ["1", "Heritage-tech project"], ["37", "Profile views"]],
      panels: [list("Heritage-tech project: Moving Kondapalli dancer", [["Motion: servo base", "~ok:Done"], ["Light: LED eyes", "~warn:In progress"], ["Sound: folk tune chip", "~info:Planned"]]),
        list("Opportunities", [["Heritage-Tech Challenge 2027", "~ok:Open"], ["Craft fair buyers · Vijayawada", "~info:12 Jan"], ["Team Agri-Bots wants to partner", "~warn:Reply"]])] },
    modules: {
      portfolio: [panels(list("Kondapalli wooden toys", [["Craft", "Kondapalli toys (GI tag)"], ["Years of practice", "22"], ["Photos", "8 uploaded"]])), actions("Edit profile", "Add photos")],
      collaborations: [table("Maker teams", ["Team", "Skills", "School", ""], [["Team Agri-Bots", "Servos, LEDs", "ZPHS Guntur", "!b:Meet"], ["Spark Girls", "Sound, Arduino", "KV Vijayawada", "!b:Meet"]])],
      projects: [table("Heritage-tech projects", ["Project", "Team", "Stage"], [["Moving Kondapalli dancer", "Team Agri-Bots", "~warn:Light in progress"], ["Singing elephant toy", "Spark Girls", "~info:Planned"]]), actions("+ Start a project")],
      opportunities: [table("Products", ["Product", "Price", "Enquiries"], [["Moving dancer (prototype)", "₹3,200", "6"], ["LED-eye horse", "₹1,800", "3"]])],
      challenges: [table("Challenges", ["Challenge", "Deadline", "Status", ""], [["Heritage-Tech Challenge 2027", "15 Feb 2027", "~ok:Open", "!b:Apply"]])],
    },
  },
  KS: {
    home: { kpis: [["14", "Kits in catalogue"], ["9", "Linked to projects"], ["22", "Orders this month"], ["4.6★", "Rating"]],
      panels: [bars("What schools are asking for", [["Line-follower kits", 38, "38 schools"], ["Soil-moisture sensors", 21, "21 schools"], ["Spare servos", 17, "17 schools"], ["Drone frames", 9, "9 schools"]]),
        list("Latest enquiries", [["KV Guntur · 30 starter kits", "~warn:Quote"], ["Agri club · drip robot parts", "~warn:Quote"], ["Fault report · motor driver #KD-12", "~bad:Open"], ["Order #212 shipped", "~ok:Done"]])] },
    modules: {
      catalogue: [actions("+ Add kit"), table("Catalogue", ["Kit", "Price", "Stock", "Rating"], [["Line-follower starter", "₹1,450", "120", "4.6★"], ["Soil sensor pack", "₹680", "300", "4.7★"], ["Servo pack (10)", "₹950", "80", "4.4★"]])],
      matches: [table("Kits and projects", ["Kit", "Linked projects", "Schools using"], [["Line-follower starter", "Line follower, Maze solver", "38"], ["Soil sensor pack", "Soil moisture alarm, Drip bot", "21"]]), actions("Link kit to project")],
      demand: [panels(bars("Schools asking (last 30 days)", [["Line follower · Guntur", 22], ["Line follower · Krishna", 16], ["Soil sensors · Prakasam", 14], ["Servos · Guntur", 10]]))],
      enquiries: [table("Enquiries and orders", ["From", "Need", "Qty", "Status", ""], [["KV Guntur", "Starter kits", "30", "~warn:Quote", "!b:Send quote"], ["Agri club", "Drip robot parts", "12", "~warn:Quote", "!b:Send quote"], ["ZPHS Guntur", "Servo packs", "5", "~ok:Shipped", "—"]])],
      faults: [table("Fault reports", ["Report", "Kit", "School", "Status", ""], [["Motor driver overheats", "Line-follower starter", "MPUPS Tenali", "~bad:Open", "!b:Replace"], ["Loose jumper wires", "Sensor pack", "ZPHS Guntur", "~ok:Resolved", "—"]])],
      lending: [table("Kit-sharing programmes", ["Programme", "Schools", "Kits", "Status"], [["Guntur cluster sharing", "5", "40", "~ok:Active"], ["Prakasam pilot", "3", "18", "~info:Starting"]])],
    },
  },
  FS: {
    home: { kpis: [["3", "Machines listed"], ["7", "Open requests"], ["31", "Orders this month"], ["4.8★", "Rating"]],
      panels: [list("Requests", [["Student · robot chassis (PLA)", "~warn:Quote"], ["Agri-Bots club · 20 gear sets", "~warn:Quote"], ["Startup Krishi AI · sensor case", "~ok:Printing"]]),
        bars("Machine usage this week", [["Prusa MK4", 82, "82%"], ["Bambu X1", 64, "64%"], ["Laser cutter", 35, "35%"]])] },
    modules: {
      services: [table("Services and machines", ["Machine", "Material", "Rate", "Status"], [["Prusa MK4", "PLA, PETG", "₹8 / g", "~ok:Available"], ["Bambu X1", "PLA, ABS", "₹10 / g", "~warn:Busy"], ["Laser cutter", "Acrylic, ply", "₹30 / min", "~ok:Available"]]), actions("+ Add machine")],
      bookings: [table("Requests and orders", ["From", "Job", "Type", "Status", ""], [["Ananya (student)", "Robot chassis", "Student", "~warn:Quote", "!b:Quote"], ["Agri-Bots club", "20 gear sets", "Club", "~warn:Quote", "!b:Quote"], ["Krishi AI", "Sensor case", "Startup", "~ok:Printing", "—"]])],
      machines: [table("Booking calendar", ["Day", "Machine", "Booked by", "Hours"], [["Mon", "Prusa MK4", "ZPHS Guntur", "3"], ["Tue", "Laser cutter", "Spark Girls", "1"], ["Thu", "Bambu X1", "Krishi AI", "5"]])],
      ratings: [kpis(["4.8★", "Average"], ["44", "Ratings"], ["Shortlisted", "Best 3D Printing Service 2026"])],
    },
  },
  SP: {
    home: { kpis: [["6", "Labs funded"], ["1,240", "Learners reached"], ["38", "Projects completed"], ["7", "Competition wins"]],
      panels: [cols("Learners reached per quarter", [["Q1", 300], ["Q2", 450], ["Q3", 650], ["Q4", 1240]], "var(--rvp-violet)"),
        list("Top funding needs in your regions", [["ZPHS Ongole · 10 starter kits", "~warn:₹45,000"], ["MPUPS Tenali · lab repair", "~warn:₹18,000"], ["Girls robotics team · travel", "~warn:₹12,000"]])] },
    modules: {
      focus: [{ k: "checks", title: "Regions", items: [["Guntur", true], ["Krishna", true], ["Prakasam", true]] }, { k: "checks", title: "Focus", items: [["Labs", true], ["Kits", true], ["Girls in STEM", true], ["Teacher training", false]] }, actions("Save focus")],
      needs: [table("Funding needs", ["School", "District", "Need", "Amount", ""], [["ZPHS Ongole", "Prakasam", "10 starter kits", "₹45,000", "!b:Fund"], ["MPUPS Tenali", "Guntur", "Lab repair", "₹18,000", "!b:Fund"], ["Spark Girls team", "Krishna", "Competition travel", "₹12,000", "!b:Fund"]])],
      funded: [table("My funded items", ["Item", "School", "Amount", "Status"], [["Robotics lab", "ZPHS Guntur", "₹3,20,000", "~ok:Running"], ["20 sensor kits", "KV Vijayawada", "₹13,600", "~ok:Delivered"]])],
      outcomes: [kpis(["1,240", "Learners reached"], ["38", "Projects completed"], ["7", "Competition wins"], ["46%", "Girls"]), table("Impact reports", ["Report", "Period", ""], [["Q3 impact report", "Jul–Sep 2026", "!b:PDF"], ["Q4 impact report", "Oct–Dec 2026", "~warn:In Jan"]])],
      visibility: [table("Events", ["Event", "Date", "Your visibility"], [["District Robotics Meet", "12 Jan 2027", "Logo on banners + award"], ["Smart Farm Hackathon", "5 Dec 2026", "Title sponsor"]])],
    },
  },
  IP: {
    home: { kpis: [["4", "Skills you need"], ["56", "Matching portfolios"], ["2", "Problem statements"], ["5", "Shortlisted"]],
      panels: [bars("Portfolios by skill", [["Embedded C", 21], ["Computer vision", 14], ["CAD / 3D design", 12], ["Drones", 9]]),
        list("Your problem statements", [["Low-cost milking sensor", "~ok:12 ideas"], ["Warehouse sorting bot", "~ok:5 ideas"], ["Internship: robotics intern", "~info:18 applied"]])] },
    modules: {
      skills: [table("Skills you need", ["Skill", "Level", "Openings"], [["Embedded C", "Intermediate", "3"], ["Computer vision", "Beginner", "2"], ["CAD / 3D design", "Intermediate", "2"], ["Drones", "Beginner", "1"]]), actions("+ Add skill")],
      talent: [table("Talent by skill", ["Learner", "Skill", "Portfolio", "Level", ""], [["A. R. (Grade 9)", "Embedded C", "3 projects", "~ok:Strong", "!b:Shortlist"], ["K. M. (ITI)", "CAD / 3D design", "5 projects", "~ok:Strong", "!b:Shortlist"], ["S. R. (Polytechnic)", "Computer vision", "2 projects", "~info:Growing", "!b:Shortlist"]])],
      problems: [actions("+ Post problem statement"), table("Problem statements", ["Problem", "Sector", "Ideas", "Status"], [["Low-cost milking sensor", "Agriculture & Dairy", "12", "~ok:Open"], ["Warehouse sorting bot", "Manufacturing & Industrial", "5", "~ok:Open"]])],
      internships: [table("Internships", ["Internship", "Duration", "Applied", "Status"], [["Robotics intern", "8 weeks", "18", "~ok:Open"], ["CV intern", "6 weeks", "9", "~info:Draft"]])],
      collaborations: [table("School outreach", ["School", "Distance", "Last contact", ""], [["ZPHS Guntur", "4 km", "Oct", "!b:Plan visit"], ["KV Vijayawada", "32 km", "—", "!b:Plan visit"]])],
      shortlist: [table("Shortlist", ["Learner", "Skill", "Next step"], [["K. M. (ITI)", "CAD / 3D design", "Interview"], ["S. R. (Polytechnic)", "Computer vision", "Problem task"]])],
    },
  },
  // Phase 5: only the Parent's added modules (the Family portal's home and earlier sections are unchanged)
  PA: {
    modules: {
      verified: [table("Verified activities", ["Activity", "Type", "Verified", "Cost", ""], [["Agri-Bots club", "Club", "~ok:Verified", "Free", "!b:Details"], ["Drone camp · MakerSkills", "Course", "~ok:Verified", "₹1,500", "!b:Details"], ["Ravi Kumar", "Mentor", "~ok:Verified", "Free", "!b:Details"]])],
      certificates: [table("Certificates", ["Certificate", "Date", ""], [["District Robotics Meet · 2nd place", "12 Oct 2026", "!b:PDF"], ["First circuit badge", "2 Sep 2026", "!b:PDF"]])],
    },
  },
};
