// Admin › Users & Roles, Moderator column (owner's spec of 03-12-2026): the "No" / "Yes" pill and the "Make moderator" / "Remove
// moderator" button sit side by side on ONE line at every width; the column is never narrower than 230px; 768-1279px the table
// scrolls sideways inside its card with a smaller button; below 768px every member is a card. Layout only: the button sends what it
// sent before. Real SQL on the in-process database (tests/helpers.ts).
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
import { pool } from "../src/lib/db";
import { setModerator } from "../src/lib/moderators";

const SECRET = "unit-test-secret-unit-test-secret-1234";
const raw = async () => renderToStaticMarkup((await UsersPage()) as React.ReactElement);
const CSS = readFileSync("src/app/admin/admin.css", "utf8").replace(/\r\n/g, "\n").replace(/\/\*[\s\S]*?\*\//g, "");
const rowOf = (h: string, label: string) => h.match(new RegExp(`<div class="moderator-cell">((?:(?!</div>)[\\s\\S])*aria-label="${label}"[\\s\\S]*?)</div>`))?.[1] ?? "";
const filesUsing = (dir: string, word: string): string[] => readdirSync(dir, { withFileTypes: true }).flatMap((d) => {
  const p = `${dir}/${d.name}`;
  if (d.isDirectory()) return filesUsing(p, word);
  return /\.(tsx?|css)$/.test(d.name) && readFileSync(p, "utf8").includes(word) ? [p] : [];
});
let admin: { id: string }, ravi: { id: string };

beforeEach(async () => {
  vi.stubEnv("SESSION_SECRET", SECRET);
  vi.spyOn(console, "error").mockImplementation(() => undefined);
  admin = await seedUser({ email: "boss@example.com", role: "admin", fullName: "The Boss" });
  await seedUser({ email: "e2e-member-bboy@example.com", role: "TC", fullName: "Sita Devi" });
  ravi = await seedUser({ email: "ravi.kumar@example.com", role: "TC", fullName: "Ravi Kumar" });
  m.cookie = createSessionToken({ id: admin.id, role: "admin" }, false, Date.now(), { SESSION_SECRET: SECRET } as never).token;
});
afterEach(() => { vi.unstubAllEnvs(); vi.restoreAllMocks(); });

describe("Users & Roles: the Moderator cell is one row, the pill then the button", () => {
  it("puts the 'No' pill and 'Make moderator' in one .moderator-cell, in that order", async () => {
    const row = rowOf(await raw(), "Make a moderator: Sita Devi");
    expect(row).toMatch(/^<span class="adm-pill mute">No<\/span><button [^>]*>Make moderator<\/button>$/);
  });

  it("puts the 'Yes' pill and 'Remove moderator' in one row for a moderator", async () => {
    expect((await setModerator(pool as never, Number(admin.id), Number(ravi.id), true)).ok).toBe(true);
    const row = rowOf(await raw(), "Remove moderator flag from Ravi Kumar");
    expect(row).toMatch(/^<span class="adm-pill">Yes<\/span><button [^>]*>Remove moderator<\/button>$/);
  });

  it("your own row: the note goes under the row, not inside it", async () => {
    const h = await raw();
    expect(rowOf(h, "Make a moderator: The Boss")).not.toContain("Your own flag");
    expect(h).toMatch(/<div class="moderator-toggle"><div class="moderator-cell"><span class="adm-pill mute">No<\/span><button [^>]*aria-label="Make a moderator: The Boss"[^>]*>Make moderator<\/button><\/div><p class="adm-sub">Your own flag cannot be changed.<\/p><\/div>/);
  });

  it("marks every cell the phone cards place (name, Moderator, email, role, joined, View as, verification)", async () => {
    const h = await raw();
    expect(h.match(/<tr class="adm-urow">/g)).toHaveLength(3);
    for (const cls of ["cell-wrap adm-uname", "col-moderator", "cell-wrap adm-uemail", "adm-urole", "adm-joined", "adm-uview"]) expect(h.match(new RegExp(`<td class="${cls}">`, "g")), cls).toHaveLength(3);
    expect(h.match(/<td class="adm-uverif none">—<\/td>/g)).toHaveLength(1); // the admin ("—"); the two teachers are "Pending"
    expect(h.match(/<td class="adm-uverif"><span class="adm-pill warn">Pending<\/span><\/td>/g)).toHaveLength(2);
  });
});

describe("Users & Roles: a role pill never splits a hyphenated word (owner, 04-12-2026)", () => {
  it("wraps 'in-charge' in a no-wrap span; the rest of the role stays plain text that may wrap at its spaces", async () => {
    const h = await raw();
    expect(h.match(/<td class="adm-urole"><span class="adm-pill">Teacher \/ lab <span class="adm-nobr">in-charge<\/span><\/span><\/td>/g)).toHaveLength(2);
    expect(h).toContain('<td class="adm-urole"><span class="adm-pill warn">Administrator</span></td>'); // no hyphen: unchanged markup
    expect(CSS).toContain(".rv .adm-table td.adm-urole .adm-nobr{white-space:nowrap}");
  });

  it("copies as the same plain text: no added characters (soft hyphen, no-break hyphen, joiners, zero-width spaces)", async () => {
    const pills = [...(await raw()).matchAll(/<td class="adm-urole"><span class="adm-pill[^"]*">([\s\S]*?)<\/span><\/td>/g)].map((m) => m[1]);
    const text = pills.map((p) => p.replace(/<[^>]+>/g, ""));
    expect(text.sort()).toEqual(["Administrator", "Teacher / lab in-charge", "Teacher / lab in-charge"]);
    for (const t of text) expect(t).not.toMatch(/[­‑⁠​-‍﻿]|&[#\w]+;|<!--/);
  });
});

describe("Users & Roles: the Moderator column's CSS", () => {
  it("one flex row, 8px gap, never wrapped, neither child shrinks; the column at least 230px", () => {
    expect(CSS).toContain(".rv .moderator-cell{display:flex;align-items:center;gap:8px;flex-wrap:nowrap;white-space:nowrap}");
    expect(CSS).toContain(".rv .moderator-cell>*{flex-shrink:0}");
    expect(CSS).toContain(".rv .adm-table td.col-moderator{min-width:230px;vertical-align:middle}");
    expect(CSS).toContain(".rv .moderator-toggle .adm-sub{width:0;min-width:100%;"); // a note wraps to the row's width
  });

  it("768-1279px: a smaller button (12px, 6px 12px); the table keeps scrolling inside its card", () => {
    expect(CSS).toContain("@media (min-width:768px) and (max-width:1279.98px){.rv .adm-table td.col-moderator .moderator-cell .btn{font-size:12px;padding:6px 12px}}");
    expect(CSS).toMatch(/\.rv \.adm-tablewrap\{overflow-x:auto;/);
  });

  it("from 1280px the table fits its card: only a long role may go onto two lines inside its pill", () => {
    expect(CSS).toContain("@media (min-width:1280px){.rv .adm-table td.adm-urole{width:calc(14.4em + 20px)}.rv .adm-table td.adm-urole .adm-pill{white-space:normal}\n  .rv .adm-table:has(tr.adm-urow) :is(th,td){padding-left:8px;padding-right:8px}}");
  });

  it("below 768px: cards; the MODERATOR label left of the pill and button; View as across the card", () => {
    const phone = CSS.slice(CSS.indexOf("@media (max-width:767.98px){\n  .rv .adm-tablewrap:has(tr.adm-urow)"));
    const block = phone.slice(0, phone.indexOf("\n}\n"));
    expect(block).toContain(".rv .adm-table:has(tr.adm-urow)>thead{display:none}");
    expect(block).toMatch(/\.rv \.adm-table tr\.adm-urow\{container:ucard\/inline-size;display:flex;flex-wrap:wrap;/);
    // baseline: the label lines up with the pill and button, also when a note sits under them (your own row)
    expect(block).toMatch(/td\.col-moderator\{order:3;flex:1 1 100%;display:flex;flex-wrap:wrap;align-items:baseline;justify-content:space-between;/);
    expect(block).toContain('td.col-moderator::before{content:"Moderator";');
    expect(block).toContain(".rv .adm-table tr.adm-urow .moderator-cell .btn{font-size:12px;padding:6px 12px}");
    expect(block).toContain(".rv .adm-table tr.adm-urow>td.adm-uview>.btn{display:block;width:100%;text-align:center}");
  });

  it("in the narrowest cards (a 320-360px phone): 'MOD.', a 6px gap and 5px 10px buttons, still one row", () => {
    const narrow = CSS.match(/@container ucard \(max-width:300px\)\{([\s\S]*?)\n\}/)?.[1] ?? "";
    expect(narrow).toContain('td.col-moderator::before{content:"Mod."}');
    expect(narrow).toContain(".moderator-cell{gap:6px}");
    expect(narrow).toContain(".moderator-cell .btn{padding:5px 10px}");
    expect(narrow).not.toMatch(/wrap|column/);
  });

  it("is this page's alone: the new classes are used by the Users page, its toggle and admin.css only", () => {
    expect(filesUsing("src", "moderator-cell").sort()).toEqual(["src/app/admin/_components/ModeratorToggle.tsx", "src/app/admin/admin.css"]);
    expect(filesUsing("src", "adm-urow").sort()).toEqual(["src/app/admin/admin.css", "src/app/admin/users/page.tsx"]);
    expect(filesUsing("src", "adm-nobr").sort()).toEqual(["src/app/admin/admin.css", "src/app/admin/users/page.tsx"]);
  });
});
