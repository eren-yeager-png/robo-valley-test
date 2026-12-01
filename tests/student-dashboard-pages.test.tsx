// Every Student Dashboard page rendered from real records (the demo seed on an in-process database) for a signed-in student, through
// the same page functions the app runs: each page shows the student's OWN records only, sample rows carry a "Sample" badge and are
// hidden on production, downloads go through the owner-checked endpoints, and no admin or moderator link appears.
import { renderToStaticMarkup } from "react-dom/server";
import { afterAll, beforeAll, beforeEach, describe, expect, it, vi } from "vitest";
import type { PGlite } from "@electric-sql/pglite";
import { migratedClone } from "./helpers/migratedClone";
import { createSessionToken } from "../src/lib/session";
import { seedStudentDemo } from "../scripts/seed-student-demo.mjs";

const SECRET = "unit-test-secret-unit-test-secret-1234";
const st = vi.hoisted(() => ({ cookie: undefined as string | undefined, pg: null as any }));
vi.mock("next/headers", () => ({ cookies: async () => ({ get: (n: string) => (n === "rv_session" && st.cookie ? { name: n, value: st.cookie } : undefined) }) }));
vi.mock("next/navigation", () => ({
  redirect: (to: string) => { throw new Error("REDIRECT:" + to); }, notFound: () => { throw new Error("NOT_FOUND"); },
  usePathname: () => "/dashboard", useRouter: () => ({ push: vi.fn(), replace: vi.fn(), refresh: vi.fn() }),
}));
vi.mock("../src/lib/db", () => ({ pool: { query: (sql: string, params?: unknown[]) => st.pg.query(sql, params) } }));

import DashboardLayout from "../src/app/dashboard/layout";
import DashboardHome from "../src/app/dashboard/page";
import SectionPage from "../src/app/dashboard/[section]/page";
import NotificationsPage from "../src/app/dashboard/notifications/page";

let pg: PGlite;
let ids: Record<string, number> = {};
const html = async (node: Promise<React.ReactNode> | React.ReactNode) => renderToStaticMarkup(<>{await node}</>);
const signIn = (key: string) => { st.cookie = createSessionToken({ id: String(ids[key]), role: "ST" }, false, Date.now(), { SESSION_SECRET: SECRET } as never).token; };
const section = (slug: string) => html(SectionPage({ params: Promise.resolve({ section: slug }) }));
async function everyPage() {
  const out: Record<string, string> = { home: await html(DashboardLayout({ children: await DashboardHome() })), notifications: await html(NotificationsPage()) };
  for (const slug of ["projects", "mentors", "clubs", "competitions", "portfolio"]) out[slug] = await section(slug);
  return out;
}

beforeAll(async () => {
  ({ pg } = await migratedClone());
  st.pg = pg;
  ids = (await seedStudentDemo(pg)).ids as Record<string, number>;
});
afterAll(async () => { await pg.close(); });
beforeEach(() => {
  vi.stubEnv("SESSION_SECRET", SECRET);
  vi.stubEnv("VERCEL_ENV", "preview");
  vi.stubEnv("DEMO_MODE", "");
  vi.spyOn(console, "error").mockImplementation(() => {});
});

describe("a student's pages show their own records (sample data on a preview copy)", () => {
  it("every page has content from the student's records, each sample marked", async () => {
    signIn("ananya.student");
    const p = await everyPage();
    expect(p.home).toContain("Welcome, Ananya!");
    expect(p.home).toMatch(/<span class="lab">Learning progress<\/span><span class="val">\d+%<\/span>/);
    expect(p.home).toContain("Show the numbers"); // every chart has its table
    expect(p.projects).toContain("Line-follower robot");
    expect(p.projects).toContain("Smart dustbin");
    expect(p.projects).toContain("Buzzer"); // the plant alarm needs a kit the school's list doesn't have
    expect(p.projects).not.toContain("3D-printed robot arm"); // for another class
    expect(p.projects).toMatch(/aria-pressed="true"/);
    expect(p.projects).toMatch(/aria-pressed="false"/);
    expect(p.mentors).toContain("Ravi Kumar");
    expect(p.mentors).toContain("Priya Sharma");
    expect(p.clubs).toContain("AgriBots");
    expect(p.clubs).toContain("Earlier"); // the club she left
    expect(p.competitions).toContain("Runner-up");
    expect(p.competitions).toContain("not published yet");
    expect(p.portfolio).toContain("RoboCity League – district round: Runner-up");
    expect(p.notifications).toContain("Coming up");
    for (const [name, out] of Object.entries(p)) expect(out, name).toContain('class="st-sample"');
  });

  it("never another student's records: Kiran's mentor note and progress are not on Ananya's pages, and the other way round", async () => {
    signIn("ananya.student");
    const a = Object.values(await everyPage()).join("\n");
    expect(a).not.toContain("Helping with drone basics."); // Kiran's mentor note
    expect(a).not.toContain("Kiran");
    signIn("kiran.student");
    const k = await everyPage();
    expect(Object.values(k).join("\n")).not.toContain("Ananya");
    expect(k.mentors).toContain("Helping with drone basics.");
    expect(k.mentors).not.toContain("Ravi Kumar"); // assigned to Ananya only
    expect(k.portfolio).not.toContain("Line-follower robot – build log");
  });

  it("downloads only through the owner-checked endpoints, and no admin, moderator or other-portal link", async () => {
    signIn("ananya.student");
    const p = Object.values(await everyPage()).join("\n");
    const hrefs = [...p.matchAll(/href="([^"]+)"/g)].map((m) => m[1]);
    for (const h of hrefs.filter((x) => /download|\/api\//.test(x))) expect(h).toMatch(/^\/api\/student\/(certificates|portfolio|attachments)\/\d+$/);
    expect(hrefs.filter((x) => /^\/(admin|moderation)/.test(x))).toEqual([]);
    expect(p).not.toMatch(/\.pdf"|data:application/);
  });

  it("a minor: the consent tile says Pending, naming the guardian only when there is a guardian record (the box needs that record, as before)", async () => {
    const id = ids["ananya.student"];
    const BOX = 'class="box warn" role="status"><b>Parent or guardian consent is pending.</b>';
    signIn("ananya.student");
    await pg.query("UPDATE users SET age_category = 'minor' WHERE id = $1", [id]);
    try {
      let home = await html(DashboardHome());
      expect(home).toContain('<span class="lab">Parent or guardian consent</span><span class="val">Pending</span></a>'); // no guardian line
      expect(home).not.toContain(BOX);
      await pg.query("INSERT INTO guardian_details (user_id, guardian_name, guardian_relationship, guardian_mobile) VALUES ($1, 'Lakshmi', 'Mother', '9000000000')", [id]);
      home = await html(DashboardHome());
      expect(home).toContain('<span class="val">Pending</span><span class="sub">Mother: Lakshmi</span>');
      expect(home).toContain(BOX);
      await pg.query("UPDATE guardian_details SET consent_status = 'granted' WHERE user_id = $1", [id]);
      home = await html(DashboardHome());
      expect(home).toContain('<span class="val">Granted</span><span class="sub">Mother: Lakshmi</span>');
      expect(home).not.toContain(BOX);
    } finally {
      await pg.query("DELETE FROM guardian_details WHERE user_id = $1", [id]);
      await pg.query("UPDATE users SET age_category = 'adult' WHERE id = $1", [id]);
    }
  });

  it("on production the sample rows are hidden (friendly empty states instead), unless DEMO_MODE=1", async () => {
    vi.stubEnv("VERCEL_ENV", "production");
    signIn("ananya.student");
    const p = await everyPage();
    for (const [name, out] of Object.entries(p)) expect(out, name).not.toContain('class="st-sample"');
    expect(p.projects).toContain("No projects yet");
    expect(p.clubs).toContain("No clubs or teams yet");
    expect(p.mentors).toContain("No mentor yet");
    expect(p.competitions).toContain("No competitions yet");
    expect(p.portfolio).toContain("No certificates yet");
    vi.stubEnv("DEMO_MODE", "1");
    expect(await section("projects")).toContain("Line-follower robot");
  });
});
