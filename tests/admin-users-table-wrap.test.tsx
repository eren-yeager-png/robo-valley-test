// Admin › Users & Roles at 1280px (owner, 03-12-2026): an email breaks only at sensible points (after "@", ".", "-", "_" or "+"),
// never inside a word, and "Joined" is the date and the time, each kept whole, so the table fits its card. Only
// this page changes: the shared text-wrap.css is not touched. Real SQL on the in-process database (tests/helpers.ts).
import { readdirSync, readFileSync } from "node:fs";
import { renderToStaticMarkup } from "react-dom/server";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { seedUser } from "./helpers";
import { createSessionToken } from "../src/lib/session";

const m = vi.hoisted(() => ({ cookie: undefined as string | undefined }));
vi.mock("../src/lib/db", async () => { const c = await import("./helpers/currentPool"); return { get pool() { return c.getPool(); } }; });
vi.mock("next/headers", () => ({
  cookies: async () => ({ get: (n: string) => (n === "rv_session" && m.cookie ? { name: n, value: m.cookie } : undefined) }),
}));
vi.mock("next/navigation", () => ({
  redirect: (to: string) => { throw new Error("REDIRECT:" + to); },
  useRouter: () => ({ push: vi.fn(), replace: vi.fn(), refresh: vi.fn() }),
}));

import UsersPage from "../src/app/admin/users/page";

const SECRET = "unit-test-secret-unit-test-secret-1234";
const raw = async () => renderToStaticMarkup((await UsersPage()) as React.ReactElement);
const cellsOf = (h: string, cls: string) => [...h.matchAll(new RegExp(`<td class="${cls}">([\\s\\S]*?)</td>`, "g"))].map((x) => x[1]);
const noTags = (s: string) => s.replace(/<[^>]+>/g, "");
const CSS = readFileSync("src/app/admin/admin.css", "utf8").replace(/\r\n/g, "\n");
const filesUsing = (dir: string, word: string): string[] => readdirSync(dir, { withFileTypes: true }).flatMap((d) => {
  const p = `${dir}/${d.name}`;
  if (d.isDirectory()) return filesUsing(p, word);
  return /\.(tsx?|css)$/.test(d.name) && readFileSync(p, "utf8").includes(word) ? [p] : [];
});

beforeEach(async () => {
  vi.stubEnv("SESSION_SECRET", SECRET);
  vi.spyOn(console, "error").mockImplementation(() => undefined);
  const admin = await seedUser({ email: "boss@example.com", role: "admin", fullName: "The Boss" });
  await seedUser({ email: "e2e-member-bboy@example.com", role: "TC", fullName: "Sita Devi" });
  await seedUser({ email: "first_last+robots@mail.school.example.com", role: "ST", fullName: "Neha Sharma" });
  m.cookie = createSessionToken({ id: admin.id, role: "admin" }, false, Date.now(), { SESSION_SECRET: SECRET } as never).token;
});
afterEach(() => { vi.unstubAllEnvs(); vi.restoreAllMocks(); });

describe("Users & Roles: emails break only at sensible points", () => {
  it("puts a break point after every @ . - _ and + of the address, and nowhere else", async () => {
    const emails = cellsOf(await raw(), "cell-wrap adm-uemail").filter((c) => c.includes("@"));
    expect(emails).toContain("e2e-<wbr/>member-<wbr/>bboy@<wbr/>example.<wbr/>com");
    expect(emails).toContain("first_<wbr/>last+<wbr/>robots@<wbr/>mail.<wbr/>school.<wbr/>example.<wbr/>com");
    expect(emails).toContain("boss@<wbr/>example.<wbr/>com");
    for (const e of emails) {
      // every break point follows one of the five characters, and every one of those characters (but the last) is followed by one
      expect(e.split("<wbr/>").slice(0, -1).every((part) => /[@._+-]$/.test(part))).toBe(true);
      expect(e.split("<wbr/>").length - 1).toBe((noTags(e).match(/[@._+-](?=.)/g) ?? []).length);
    }
  });

  it("adds no character: the address a person reads and copies is exactly the stored one", async () => {
    const emails = cellsOf(await raw(), "cell-wrap adm-uemail").filter((c) => c.includes("@")).map(noTags);
    expect(emails.sort()).toEqual(["boss@example.com", "e2e-member-bboy@example.com", "first_last+robots@mail.school.example.com"]);
  });
});

describe("Users & Roles: Joined is the date and the time, each kept whole", () => {
  it("writes every join date as two pieces, the date and the time, with one space between them", async () => {
    const joined = cellsOf(await raw(), "adm-joined");
    expect(joined).toHaveLength(3); // one per person, and only in this table (not in "Recent moderator changes")
    for (const j of joined) expect(j).toMatch(/^<span>\d{4}-\d{2}-\d{2}<\/span> <span>\d{2}:\d{2} UTC<\/span>$/);
  });

  it("keeps each piece on one line, and lets the time move under the date only from 1024px when the table needs the room", () => {
    expect(CSS).toMatch(/\.rv \.adm-table td\.adm-joined>span\{white-space:nowrap\}/);
    const media = CSS.match(/@media \(min-width:1024px\)\{\.rv \.adm-table td\.adm-joined\{width:calc\(([\d.]+)em \+ 20px\)\}\}/);
    expect(media, "the one-line width of Joined, set from 1024px only").not.toBeNull();
    // the class is this page's alone (two rules, plus the three phone-card rules), so no other admin table changes
    expect(CSS.replace(/\/\*[\s\S]*?\*\//g, "").match(/adm-joined/g)?.length).toBe(5);
    expect(filesUsing("src", "adm-joined").sort()).toEqual(["src/app/admin/admin.css", "src/app/admin/users/page.tsx"]);
  });

  it("keeps the Users & Roles rules that were there: buttons and pills on one line from 1024px, 120px name and email, 10px sides", () => {
    expect(CSS).toContain('@media (min-width:1024px){.rv .adm-table:has(a[href$="/view"]) :is(.btn,.adm-pill),.rv .adm-table:has(a[href$="/view"]) td:not(.cell-wrap):not(:has(*)){white-space:nowrap}');
    expect(CSS).toContain('.rv .adm-table:has(a[href$="/view"]) td.cell-wrap{min-width:120px}');
    expect(CSS).toContain('.rv .adm-table:has(a[href$="/view"]) :is(th,td){padding-left:10px;padding-right:10px}}');
    expect(CSS).toContain(".rv .adm-table td.cell-wrap{overflow-wrap:anywhere;min-width:160px}"); // phones and tablets as before
  });
});
