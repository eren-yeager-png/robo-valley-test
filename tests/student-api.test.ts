// The Student Dashboard's endpoints, end to end on a migrated in-process database with real signed session cookies:
//   POST /api/student/progress, GET /api/student/certificates/<id>, /portfolio/<id>, /attachments/<id>.
// Students only (401 signed out, 403 any other role); the user id always comes from the session; somebody else's id, an unknown id
// and a hidden sample all answer the same 404; files keep their type and are never cached or sniffed.
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import type { PGlite } from "@electric-sql/pglite";
import { createHash } from "node:crypto";
import { migratedClone } from "./helpers/migratedClone";
import { createSessionToken } from "../src/lib/session";

const SECRET = "unit-test-secret-unit-test-secret-1234";
const st = vi.hoisted(() => ({ cookie: undefined as string | undefined, pg: null as any }));
vi.mock("next/headers", () => ({ cookies: async () => ({ get: (n: string) => (n === "rv_session" && st.cookie ? { name: n, value: st.cookie } : undefined) }) }));
vi.mock("../src/lib/db", () => ({ pool: { query: (sql: string, params?: unknown[]) => st.pg.query(sql, params) } }));

import { POST as progress } from "../src/app/api/student/progress/route";
import { GET as certificate } from "../src/app/api/student/certificates/[id]/route";
import { GET as portfolio } from "../src/app/api/student/portfolio/[id]/route";
import { GET as attachment } from "../src/app/api/student/attachments/[id]/route";

let pg: PGlite;
const q = async (sql: string, params: unknown[] = []) => (await pg.query(sql, params as never)).rows as any[];
const one = async (sql: string, params: unknown[] = []) => (await q(sql, params))[0];
const sha = (b: Buffer) => createHash("sha256").update(b).digest("hex");
async function user(name: string, role: string, profile: Record<string, unknown> = { class: "Class 9–10" }) {
  return Number((await one("INSERT INTO users (full_name, email, role, password_hash, profile, email_verification, age_category) VALUES ($1, $2, $3, 'x', $4::jsonb, 'email', 'adult') RETURNING id",
    [name, `${name.toLowerCase()}@example.test`, role, JSON.stringify(profile)])).id);
}
const signIn = (id: number, role = "ST") => { st.cookie = createSessionToken({ id: String(id), role }, false, Date.now(), { SESSION_SECRET: SECRET } as never).token; };
const params = (id: string) => ({ params: Promise.resolve({ id }) });
const get = (fn: typeof certificate, path: string, id: string) => fn(new Request(`http://localhost${path}/${id}`), params(id));
const post = (body: unknown, headers: Record<string, string> = {}) =>
  progress(new Request("http://localhost/api/student/progress", { method: "POST", headers: { "content-type": "application/json", host: "localhost", ...headers }, body: typeof body === "string" ? body : JSON.stringify(body) }));

let asha = 0, ravi = 0, teacher = 0;
beforeEach(async () => {
  ({ pg } = await migratedClone());
  st.pg = pg;
  vi.stubEnv("SESSION_SECRET", SECRET);
  vi.stubEnv("VERCEL_ENV", "preview");
  vi.stubEnv("DEMO_MODE", "");
  vi.spyOn(console, "error").mockImplementation(() => {});
  asha = await user("Asha", "ST"); ravi = await user("Ravi", "ST"); teacher = await user("Tara", "TC");
  st.cookie = undefined;
});
afterEach(async () => { vi.unstubAllEnvs(); vi.restoreAllMocks(); await pg.close(); });

describe("who may call them", () => {
  it("signed out: 401 on every endpoint, and nothing is written", async () => {
    expect((await post({ stepId: 1, done: true })).status).toBe(401);
    for (const [fn, path] of [[certificate, "/api/student/certificates"], [portfolio, "/api/student/portfolio"], [attachment, "/api/student/attachments"]] as const) {
      expect((await get(fn, path, "1")).status).toBe(401);
    }
    expect(await q("SELECT 1 FROM student_project_progress")).toEqual([]);
  });

  it("any other role (a teacher, even with a cookie that claims ST): 403 on every endpoint", async () => {
    signIn(teacher, "ST"); // the role is read from the database, not from the cookie
    expect((await post({ stepId: 1, done: true })).status).toBe(403);
    for (const [fn, path] of [[certificate, "/api/student/certificates"], [portfolio, "/api/student/portfolio"], [attachment, "/api/student/attachments"]] as const) {
      const r = await get(fn, path, "1");
      expect(r.status).toBe(403);
      expect(await r.json()).toMatchObject({ error: "FORBIDDEN" });
    }
  });
});

describe("POST /api/student/progress", () => {
  async function steps() {
    const p = Number((await one("INSERT INTO projects (title, class_levels) VALUES ('Line follower', ARRAY['Class 9–10']) RETURNING id")).id);
    const other = Number((await one("INSERT INTO projects (title, class_levels) VALUES ('Robot arm', ARRAY['Polytechnic']) RETURNING id")).id);
    const s1 = Number((await one("INSERT INTO project_steps (project_id, position, title) VALUES ($1, 1, 'Build') RETURNING id", [p])).id);
    await q("INSERT INTO project_steps (project_id, position, title) VALUES ($1, 2, 'Wire')", [p]);
    const foreign = Number((await one("INSERT INTO project_steps (project_id, position, title) VALUES ($1, 1, 'Print') RETURNING id", [other])).id);
    return { p, s1, foreign };
  }

  it("ticks the student's own step and answers the project's new figures; unticks it again", async () => {
    const { p, s1 } = await steps();
    signIn(asha);
    const r = await post({ stepId: s1, done: true });
    expect(r.status).toBe(200);
    expect(r.headers.get("cache-control")).toBe("no-store");
    expect(await r.json()).toEqual({ success: true, projectId: p, done: 1, total: 2, percent: 50, status: "in_progress" });
    expect((await q("SELECT user_id::int AS u FROM student_project_progress")).map((x) => x.u)).toEqual([asha]);
    expect(await (await post({ stepId: s1, done: false })).json()).toMatchObject({ done: 0, status: "not_started" });
    expect(await q("SELECT 1 FROM student_project_progress")).toEqual([]);
  });

  it("a step of a project the student can't see, or one that doesn't exist: the same 404, nothing written", async () => {
    const { foreign } = await steps();
    signIn(asha);
    for (const stepId of [foreign, 999999]) {
      const r = await post({ stepId, done: true });
      expect(r.status).toBe(404);
      expect(await r.json()).toMatchObject({ error: "NOT_FOUND" });
    }
    expect(await q("SELECT 1 FROM student_project_progress")).toEqual([]);
  });

  it("the user id can't be smuggled in, and malformed bodies are refused (400)", async () => {
    const { s1 } = await steps();
    signIn(asha);
    for (const body of [{ stepId: s1, done: true, userId: ravi }, { stepId: String(s1), done: true }, { stepId: s1, done: "yes" }, { stepId: -1, done: true },
      { stepId: 1.5, done: true }, { stepId: 2 ** 31, done: true }, [s1], "not json", null]) {
      expect((await post(body)).status).toBe(400);
    }
    expect(await q("SELECT 1 FROM student_project_progress")).toEqual([]);
  });

  it("a cross-site request is blocked (403) before anything else", async () => {
    const { s1 } = await steps();
    signIn(asha);
    expect((await post({ stepId: s1, done: true }, { origin: "https://evil.example" })).status).toBe(403);
    expect(await q("SELECT 1 FROM student_project_progress")).toEqual([]);
  });
});

describe("downloads: the owner only, in the original format", () => {
  const pdf = Buffer.from("%PDF-1.4 a real certificate");
  const png = Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a, 1, 2, 3]);
  async function files() {
    const mine = Number((await one("INSERT INTO certificates (user_id, title, issuer, file_name, mime, byte_size, file_sha256, data) VALUES ($1, 'Runner-up', 'RoboCity League', 'runner-up.pdf', 'application/pdf', $2, $3, $4) RETURNING id", [asha, pdf.length, sha(pdf), pdf])).id);
    const his = Number((await one("INSERT INTO certificates (user_id, title, issuer, file_name, mime, byte_size, file_sha256, data) VALUES ($1, 'His', 'X', 'his.pdf', 'application/pdf', $2, $3, $4) RETURNING id", [ravi, pdf.length, sha(pdf), pdf])).id);
    const sample = Number((await one("INSERT INTO certificates (user_id, title, issuer, issued_on, is_demo) VALUES ($1, 'ATL Club – active member', 'School', '2026-11-04', true) RETURNING id", [asha])).id);
    const photo = Number((await one("INSERT INTO portfolio_items (user_id, kind, title, file_name, mime, byte_size, file_sha256, data) VALUES ($1, 'work_sample', 'Robot photo', 'robot.png', 'image/png', $2, $3, $4) RETURNING id", [asha, png.length, sha(png), png])).id);
    const link = Number((await one("INSERT INTO portfolio_items (user_id, kind, title, link_url) VALUES ($1, 'work_sample', 'Video', 'https://video.example/1') RETURNING id", [asha])).id);
    const sampleDoc = Number((await one("INSERT INTO portfolio_items (user_id, kind, title, is_demo) VALUES ($1, 'document', 'Build log', true) RETURNING id", [asha])).id);
    return { mine, his, sample, photo, link, sampleDoc };
  }

  it("a certificate: 200 with its type and name, never cached, never sniffed, never run as a page", async () => {
    const f = await files();
    signIn(asha);
    const r = await get(certificate, "/api/student/certificates", String(f.mine));
    expect(r.status).toBe(200);
    expect(r.headers.get("content-type")).toBe("application/pdf");
    expect(r.headers.get("content-disposition")).toBe('attachment; filename="runner-up.pdf"');
    expect(r.headers.get("cache-control")).toBe("no-store, private");
    expect(r.headers.get("x-content-type-options")).toBe("nosniff");
    expect(r.headers.get("content-security-policy")).toBe("default-src 'none'; sandbox");
    expect(Buffer.from(await r.arrayBuffer()).equals(pdf)).toBe(true);
  });

  it("someone else's id, an unknown id or a malformed id: the same 404 with no detail", async () => {
    const f = await files();
    signIn(asha);
    for (const id of [String(f.his), "999999", "0", "-1", "1e3", "abc", "1;DROP", "99999999999"]) {
      const r = await get(certificate, "/api/student/certificates", id);
      expect(r.status, id).toBe(404);
      expect(await r.json()).toEqual({ success: false, error: "NOT_FOUND", message: "There is no such file." });
    }
    signIn(ravi);
    expect((await get(certificate, "/api/student/certificates", String(f.mine))).status).toBe(404); // and the other way round
  });

  it("a sample certificate downloads a generated PDF marked SAMPLE – NOT A VALID CERTIFICATE; on production it is hidden (404) unless DEMO_MODE=1", async () => {
    const f = await files();
    signIn(asha);
    const r = await get(certificate, "/api/student/certificates", String(f.sample));
    expect(r.status).toBe(200);
    expect(r.headers.get("content-disposition")).toBe('attachment; filename="SAMPLE - ATL Club _ active member.pdf"');
    const text = Buffer.from(await r.arrayBuffer()).toString("latin1");
    expect(text.startsWith("%PDF-1.4")).toBe(true);
    expect(text).toContain("(SAMPLE \x96 NOT A VALID CERTIFICATE)");
    expect(text).toContain("Presented to Asha");
    vi.stubEnv("VERCEL_ENV", "production");
    expect((await get(certificate, "/api/student/certificates", String(f.sample))).status).toBe(404);
    vi.stubEnv("DEMO_MODE", "1");
    expect((await get(certificate, "/api/student/certificates", String(f.sample))).status).toBe(200);
  });

  it("portfolio: a file in its original format; a link-only item has no download; a sample item is a labelled PDF", async () => {
    const f = await files();
    signIn(asha);
    const r = await get(portfolio, "/api/student/portfolio", String(f.photo));
    expect(r.status).toBe(200);
    expect(r.headers.get("content-type")).toBe("image/png");
    expect(Buffer.from(await r.arrayBuffer()).equals(png)).toBe(true);
    expect((await get(portfolio, "/api/student/portfolio", String(f.link))).status).toBe(404);
    const s = await get(portfolio, "/api/student/portfolio", String(f.sampleDoc));
    expect(Buffer.from(await s.arrayBuffer()).toString("latin1")).toContain("(Sample document)");
    signIn(ravi);
    expect((await get(portfolio, "/api/student/portfolio", String(f.photo))).status).toBe(404);
  });

  it("attachments: only of the student's own PUBLISHED ideas", async () => {
    const idea = async (owner: number, status: string) => Number((await one(
      `INSERT INTO cw_contributions (user_id, contributor_name, contributor_type, kind, original, proposed, status, published_at)
       VALUES ($1, 'X', 'ST', 'New idea', '{"title":"Soil sensor"}'::jsonb, '{"title":"Soil sensor"}'::jsonb, $2, $3) RETURNING id`,
      [owner, status, status === "published" ? new Date().toISOString() : null])).id);
    const attach = (id: number) => q("INSERT INTO cw_contribution_attachments (contribution_id, file_name, mime, byte_size, file_sha256, data) VALUES ($1, 'sketch.png', 'image/png', $2, $3, $4)", [id, png.length, sha(png), png]);
    const published = await idea(asha, "published"), pending = await idea(asha, "submitted"), his = await idea(ravi, "published");
    for (const id of [published, pending, his]) await attach(id);
    signIn(asha);
    const r = await get(attachment, "/api/student/attachments", String(published));
    expect(r.status).toBe(200);
    expect(r.headers.get("content-disposition")).toBe('attachment; filename="sketch.png"');
    expect(Buffer.from(await r.arrayBuffer()).equals(png)).toBe(true);
    expect((await get(attachment, "/api/student/attachments", String(pending))).status).toBe(404);
    expect((await get(attachment, "/api/student/attachments", String(his))).status).toBe(404);
  });
});
