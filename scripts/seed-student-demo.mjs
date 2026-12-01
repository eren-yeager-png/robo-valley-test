// SAMPLE data for the Student Dashboard, for a LOCAL or PREVIEW copy of the site ONLY, so every student page has something to show:
// projects for a class with steps and progress, the school's kits, mentors, clubs and teams with activities, competitions with a
// published result, certificates and portfolio items. The names follow the product prototype (Roles.html): a line-follower robot,
// a smart dustbin, the RoboCity League, the ATL Marathon, the AgriBots team.
//
//   DEMO_MODE=1 npm run seed:student-demo -- --expect-db <database name>             # dry run: the plan; connects to nothing
//   DEMO_MODE=1 npm run seed:student-demo -- --expect-db <database name> --apply     # add it (safe to repeat: replaces its own rows)
//   DEMO_MODE=1 npm run demo:student:remove -- --expect-db <database name> --apply   # remove ONLY these sample records
//   ... --preview-host <host>   a PREVIEW database (not on this computer): only that exact host name is accepted
//
// SAFETY (the same guards as scripts/seed-contribution-demo.mjs, reused from it): never run automatically; refuses unless
// DEMO_MODE=1 is set, neither NODE_ENV nor VERCEL_ENV is "production", --expect-db names the database in DATABASE_URL, the database
// is on this computer (or is exactly --preview-host), every migration (034 included) is applied, and it holds at most 25 real accounts.
// HOW SAMPLE RECORDS ARE TOLD APART (so removal never touches real data):
//   * the four sample accounts have e-mails at the reserved, undeliverable domain demo.robovalley.test (STUDENT_DEMO_EMAILS); their
//     passwords are made up on each run and printed once;
//   * projects, school kits, mentor links, clubs, competitions, certificates and portfolio items carry is_demo = true;
//   * the rest (steps, progress, memberships, activities, entries) belongs to those rows or accounts and goes with them.
// No certificate or document file is stored: a sample certificate downloads a generated PDF marked "SAMPLE – NOT A VALID CERTIFICATE".
import bcrypt from "bcryptjs";
import pg from "pg";
import { randomBytes } from "node:crypto";
import { pathToFileURL } from "node:url";
import { assertDemoTarget, assertSafeDatabase, DEMO_DOMAIN } from "./seed-contribution-demo.mjs";

export const DEMO_UDISE = "28000000101"; // a made-up school code (the pattern of the state's codes, padded with zeros)
const at = (key) => `${key}@${DEMO_DOMAIN}`;
export const STUDENT_DEMO_USERS = [
  { key: "ananya.student", name: "Ananya Reddy", role: "ST", profile: { class: "Class 11–12", school: "Govt. Junior College, Gollapudi", udise: DEMO_UDISE, interests: ["Robotics", "Electronics", "Coding"] } },
  { key: "kiran.student", name: "Kiran Varma", role: "ST", profile: { class: "Class 11–12", school: "Govt. Junior College, Gollapudi", udise: DEMO_UDISE, interests: ["Drones", "Coding"] } },
  { key: "ravi.mentor", name: "Ravi Kumar", role: "ME", profile: { subjects: ["Robotics", "Embedded", "Electronics"], experience: "5–15 years", hoursPerMonth: "3–5", languages: ["Telugu", "English"] } },
  { key: "priya.mentor", name: "Priya Sharma", role: "ME", profile: { subjects: ["Coding", "AI / ML", "Robotics"], experience: "1–5 years", hoursPerMonth: "1–2", languages: ["English", "Hindi"] } },
];
export const STUDENT_DEMO_EMAILS = STUDENT_DEMO_USERS.map((u) => at(u.key));

export const DEMO_KITS = [
  ["Arduino Uno starter kit", 10], ["IR sensor module", 20], ["Ultrasonic sensor HC-SR04", 12], ["Servo motor SG90", 15],
  ["Soil moisture sensor", 8], ["L298N motor driver", 10], ["Robot chassis with 2 DC motors", 6], ["Breadboard and jumper wires", 30],
];
// [title, summary, classes, kits, steps, how many days ago it was added]
export const DEMO_PROJECTS = [
  ["Line-follower robot", "Build a small robot that follows a black line on the floor, using two IR sensors and an Arduino.", ["Class 9–10", "Class 11–12"],
    ["Arduino Uno starter kit", "IR sensor module", "L298N motor driver", "Robot chassis with 2 DC motors"],
    [["Check the kit", "Lay out every part and tick it against the list."], ["Build the chassis", "Fix the two motors and the castor wheel."], ["Wire the IR sensors", "Mount them 1 cm above the floor, 2 cm apart."],
      ["Upload the code", "Start from the line-follower sketch in the kit's guide."], ["Tune the sensors", "Adjust the threshold until the robot keeps to the line."], ["Run the test track", "Time three laps and note the best one."]], 90],
  ["Smart dustbin", "A dustbin lid that opens by itself when a hand comes near: an ultrasonic sensor and a servo motor.", ["Class 6–8", "Class 9–10", "Class 11–12"],
    ["Arduino Uno starter kit", "Ultrasonic sensor HC-SR04", "Servo motor SG90"],
    [["Sketch the design", "Draw where the sensor and the servo go."], ["Fix the servo to the lid", "Use the horn and two screws."], ["Wire the ultrasonic sensor", "Trigger to pin 9, echo to pin 10."],
      ["Write the open-and-close code", "Open below 15 cm, close after 3 seconds."], ["Test and decorate", "Try it ten times, then paint the bin."]], 45],
  ["Obstacle-avoiding robot", "A robot that drives around a room and turns away before it hits anything.", ["Class 9–10", "Class 11–12"],
    ["Arduino Uno starter kit", "Ultrasonic sensor HC-SR04", "L298N motor driver", "Robot chassis with 2 DC motors"],
    [["Plan the turns", "Decide when and which way the robot turns."], ["Mount the sensor", "Put the ultrasonic sensor at the front, on the servo."], ["Write the code", "Measure, stop, look left and right, then turn."],
      ["Test in a box", "Build a small maze from cardboard."], ["Show your class", "Explain how it decides where to go."]], 5],
  ["Plant-watering alarm", "Warn when a plant's soil gets too dry, with a soil moisture sensor and a buzzer.", ["Class 9–10", "Class 11–12"],
    ["Arduino Uno starter kit", "Soil moisture sensor", "Buzzer"],
    [["Read the sensor", "Print the moisture value every second."], ["Find the dry level", "Test dry and wet soil and note both values."], ["Add the buzzer", "Beep when the soil is drier than your dry level."], ["Fit it to a pot", "Keep the electronics away from water."]], 20],
  ["3D-printed robot arm", "Design and print a three-joint arm moved by servo motors.", ["Polytechnic", "Degree / B.Tech"],
    ["3D printer", "Servo motor SG90"], [["Design the parts", "Use a free 3D design tool."], ["Print and assemble", "Print the three links and the base."]], 30],
];
// [student key, project title, days ago each step was ticked]
export const DEMO_PROGRESS = [
  ["ananya.student", "Line-follower robot", [70, 66, 62, 58, 52, 47]],
  ["ananya.student", "Smart dustbin", [20, 13, 6]],
  ["kiran.student", "Line-follower robot", [40, 33]],
];
export const DEMO_MENTORS = [
  ["ananya.student", "ravi.mentor", 40, "Helps with Arduino and sensors at the school's tinkering lab on Saturdays."],
  ["ananya.student", "priya.mentor", 10, "Helping with the code for the Smart dustbin."],
  ["kiran.student", "priya.mentor", 25, "Helping with drone basics."],
];
// [name, kind, description, members [key, role, joined days ago, left days ago or null, achievement], activities [title, days from today (negative = past), detail]]
export const DEMO_CLUBS = [
  ["AgriBots", "team", "A project team building farm robots for the district science fair.",
    [["ananya.student", "captain", 75, null, "Led the team's soil-sensor prototype"], ["kiran.student", "member", 70, null, ""]],
    [["Team meeting: choose the farm problem", -72, "We picked dry soil in the school garden."], ["Prototype demo to the class", -30, "The soil sensor showed live readings."], ["Science fair practice run", 5, "Bring the robot and the poster."]]],
  ["ATL Tinkering Club", "club", "The school's Atal Tinkering Lab club: build sessions every week.",
    [["ananya.student", "member", 90, null, ""]],
    [["Soldering basics", -84, ""], ["Sensors workshop", -56, "IR, ultrasonic and soil sensors."], ["Arduino coding hour", -28, ""], ["Open lab day", -7, "Parents visited the lab."], ["Drone demo by a mentor", 10, "In the school ground."]]],
  ["Drone Club", "club", "Flying and building small drones, open to all schools nearby.",
    [["ananya.student", "member", 120, 60, ""]],
    [["First flight practice", -100, "Indoor flying with a small trainer drone."]]],
];
// [name, starts in days (negative = past), lasts days, location, results published days ago or null, entries [key, team, registered days ago, result, achievement]]
export const DEMO_COMPETITIONS = [
  ["RoboCity League – district round", -30, 1, "Vijayawada", 27, [["ananya.student", "AgriBots", 50, "runner_up", "Best use of sensors"], ["kiran.student", "AgriBots", 50, "runner_up", ""]]],
  ["Young Makers Science Fair", -3, 5, "Guntur", null, [["ananya.student", "AgriBots", 20, null, ""]]],
  ["ATL Marathon 2026", 12, 28, "Online (national)", null, [["ananya.student", "AgriBots", 8, null, ""]]],
];
// [student key, title, issuer, days ago, linked to: ["project" | "club" | "competition", its name]]
export const DEMO_CERTIFICATES = [
  ["ananya.student", "Line-follower robot – project completed", "RoboValley", 45, ["project", "Line-follower robot"]],
  ["ananya.student", "RoboCity League – district round: Runner-up", "RoboCity League", 25, ["competition", "RoboCity League – district round"]],
  ["ananya.student", "ATL Tinkering Club – active member", "Govt. Junior College, Gollapudi", 14, ["club", "ATL Tinkering Club"]],
];
// [student key, kind, title, description, days ago, project]
export const DEMO_PORTFOLIO = [
  ["ananya.student", "work_sample", "Smart dustbin – design sketch", "The first drawing of the lid, the sensor and the servo.", 19, "Smart dustbin"],
  ["ananya.student", "document", "Line-follower robot – build log", "What was built each week, with the lap times.", 46, "Line-follower robot"],
];

export const studentDemoPlan = () => ({
  users: STUDENT_DEMO_USERS.length, kits: DEMO_KITS.length, projects: DEMO_PROJECTS.length, steps: DEMO_PROJECTS.reduce((n, p) => n + p[4].length, 0),
  clubs: DEMO_CLUBS.length, competitions: DEMO_COMPETITIONS.length, certificates: DEMO_CERTIFICATES.length, portfolio: DEMO_PORTFOLIO.length,
});

const DAY = 86_400_000;
const indiaDate = (ms) => new Intl.DateTimeFormat("en-CA", { timeZone: "Asia/Kolkata" }).format(new Date(ms));

/** Removes ONLY the sample records (the four accounts by e-mail, and every is_demo row). Returns what went. Real rows are never read. */
export async function removeStudentDemo(db) {
  const n = async (sql, params) => (await db.query(sql, params)).rowCount ?? 0;
  return {
    users: await n("DELETE FROM users WHERE lower(email) = ANY ($1::text[])", [STUDENT_DEMO_EMAILS]),
    projects: await n("DELETE FROM projects WHERE is_demo"), kits: await n("DELETE FROM school_kits WHERE is_demo"),
    mentors: await n("DELETE FROM student_mentors WHERE is_demo"), clubs: await n("DELETE FROM clubs WHERE is_demo"),
    competitions: await n("DELETE FROM competitions WHERE is_demo"), certificates: await n("DELETE FROM certificates WHERE is_demo"),
    portfolio: await n("DELETE FROM portfolio_items WHERE is_demo"),
  };
}

/** Adds the sample records (replacing an earlier run's), in one transaction. Returns { ids, passwords }. `now` is for tests. */
export async function seedStudentDemo(db, { now = Date.now() } = {}) {
  const ago = (days) => new Date(now - days * DAY).toISOString();
  const dateIn = (days) => indiaDate(now + days * DAY);
  const ids = {}, passwords = {};
  await db.query("BEGIN");
  try {
    await removeStudentDemo(db);
    for (const u of STUDENT_DEMO_USERS) {
      passwords[u.key] = randomBytes(9).toString("base64url");
      ids[u.key] = Number((await db.query(
        `INSERT INTO users (full_name, email, mobile, role, district, preferred_language, age_category, password_hash, email_verification, must_change_password, profile, created_at)
         VALUES ($1, $2, '9876543210', $3, 'Krishna', 'English', 'adult', $4, 'email', false, $5::jsonb, $6) RETURNING id`,
        [u.name, at(u.key), u.role, await bcrypt.hash(passwords[u.key], 8), JSON.stringify({ ...u.profile, demo: true }), ago(130)])).rows[0].id);
    }
    for (const [name, qty] of DEMO_KITS) await db.query("INSERT INTO school_kits (school_udise, kit_name, quantity, is_demo) VALUES ($1, $2, $3, true)", [DEMO_UDISE, name, qty]);
    const projectIds = {}, stepIds = {};
    for (const [title, summary, classes, kits, steps, addedDaysAgo] of DEMO_PROJECTS) {
      const id = Number((await db.query(
        "INSERT INTO projects (title, summary, class_levels, kits, is_demo, created_at, updated_at) VALUES ($1, $2, $3::text[], $4::text[], true, $5, $5) RETURNING id",
        [title, summary, classes, kits, ago(addedDaysAgo)])).rows[0].id);
      projectIds[title] = id;
      stepIds[title] = [];
      for (const [i, [st, detail]] of steps.entries()) {
        stepIds[title].push(Number((await db.query("INSERT INTO project_steps (project_id, position, title, detail) VALUES ($1, $2, $3, $4) RETURNING id", [id, i + 1, st, detail])).rows[0].id));
      }
    }
    for (const [key, title, days] of DEMO_PROGRESS) {
      for (const [i, d] of days.entries()) await db.query("INSERT INTO student_project_progress (user_id, step_id, completed_at) VALUES ($1, $2, $3)", [ids[key], stepIds[title][i], ago(d)]);
    }
    for (const [student, mentor, days, note] of DEMO_MENTORS) {
      await db.query("INSERT INTO student_mentors (student_id, mentor_id, assigned_at, note, is_demo) VALUES ($1, $2, $3, $4, true)", [ids[student], ids[mentor], ago(days), note]);
    }
    const clubIds = {};
    for (const [name, kind, description, members, activities] of DEMO_CLUBS) {
      const id = Number((await db.query("INSERT INTO clubs (name, kind, description, school_udise, is_demo, created_at) VALUES ($1, $2, $3, $4, true, $5) RETURNING id", [name, kind, description, DEMO_UDISE, ago(150)])).rows[0].id);
      clubIds[name] = id;
      for (const [key, role, joined, left, achievement] of members) {
        await db.query("INSERT INTO club_members (club_id, user_id, role, joined_on, left_on, achievement) VALUES ($1, $2, $3, $4::date, $5::date, $6)", [id, ids[key], role, dateIn(-joined), left == null ? null : dateIn(-left), achievement]);
      }
      for (const [title, inDays, detail] of activities) await db.query("INSERT INTO club_activities (club_id, title, held_on, detail) VALUES ($1, $2, $3::date, $4)", [id, title, dateIn(inDays), detail]);
    }
    const competitionIds = {};
    for (const [name, startsIn, lasts, location, publishedAgo, entries] of DEMO_COMPETITIONS) {
      const id = Number((await db.query(
        "INSERT INTO competitions (name, starts_on, ends_on, location, results_published_at, is_demo) VALUES ($1, $2::date, $3::date, $4, $5, true) RETURNING id",
        [name, dateIn(startsIn), dateIn(startsIn + lasts - 1), location, publishedAgo == null ? null : ago(publishedAgo)])).rows[0].id);
      competitionIds[name] = id;
      for (const [key, team, registered, result, achievement] of entries) {
        await db.query("INSERT INTO competition_entries (competition_id, user_id, team_name, registered_at, result, achievement) VALUES ($1, $2, $3, $4, $5, $6)", [id, ids[key], team, ago(registered), result, achievement]);
      }
    }
    for (const [key, title, issuer, days, [kind, ref]] of DEMO_CERTIFICATES) {
      await db.query(
        "INSERT INTO certificates (user_id, title, issuer, issued_on, project_id, club_id, competition_id, is_demo, created_at) VALUES ($1, $2, $3, $4::date, $5, $6, $7, true, $8)",
        [ids[key], title, issuer, dateIn(-days), kind === "project" ? projectIds[ref] : null, kind === "club" ? clubIds[ref] : null, kind === "competition" ? competitionIds[ref] : null, ago(days)]);
    }
    for (const [key, kind, title, description, days, project] of DEMO_PORTFOLIO) {
      await db.query("INSERT INTO portfolio_items (user_id, kind, title, description, project_id, is_demo, created_at) VALUES ($1, $2, $3, $4, $5, true, $6)", [ids[key], kind, title, description, projectIds[project] ?? null, ago(days)]);
    }
    await db.query("COMMIT");
    return { ids, passwords };
  } catch (e) {
    await db.query("ROLLBACK").catch(() => undefined);
    throw e;
  }
}

// ---- command line ------------------------------------------------------------------------------------------------------------
export async function main(argv, { remove = false } = {}) {
  const arg = (k) => { const i = argv.indexOf(k); return i >= 0 ? argv[i + 1] : undefined; };
  const apply = argv.includes("--apply"), reset = remove || argv.includes("--reset");
  const name = assertDemoTarget({ url: process.env.DATABASE_URL, expectDb: arg("--expect-db"), previewHost: arg("--preview-host") });
  if (!apply) {
    const p = studentDemoPlan();
    console.log(`DRY RUN for database "${name}" (nothing was changed; add --apply to write${reset ? " the removal" : ""}).`);
    console.log(reset
      ? `Would remove the ${p.users} sample accounts (${STUDENT_DEMO_EMAILS.join(", ")}) and every Student Dashboard row marked is_demo.`
      : `Would add: ${p.users} sample accounts (2 students, 2 mentors), ${p.kits} school kits, ${p.projects} projects with ${p.steps} steps, ${p.clubs} clubs and teams, ${p.competitions} competitions, ${p.certificates} sample certificates and ${p.portfolio} portfolio items.`);
    return;
  }
  const db = new pg.Client({ connectionString: process.env.DATABASE_URL });
  await db.connect();
  try {
    await assertSafeDatabase(db);
    if (reset) {
      await db.query("BEGIN");
      const r = await removeStudentDemo(db);
      await db.query("COMMIT");
      console.log(`Removed ${r.users} sample accounts and the sample rows: ${r.projects} projects, ${r.kits} kits, ${r.mentors} mentor links, ${r.clubs} clubs, ${r.competitions} competitions, ${r.certificates} certificates, ${r.portfolio} portfolio items.`);
      return;
    }
    const r = await seedStudentDemo(db);
    console.log("Sample accounts (passwords shown ONCE; they exist only in this database):");
    for (const [k, pw] of Object.entries(r.passwords)) console.log(`  ${k.padEnd(16)} ${at(k)}  ${pw}`);
    console.log("Sign in as ananya.student to see every page of the Student Dashboard with sample data.");
  } finally {
    await db.end();
  }
}

if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) {
  main(process.argv.slice(2)).catch((e) => { console.error(String(e && e.message ? e.message : e)); process.exit(1); });
}
