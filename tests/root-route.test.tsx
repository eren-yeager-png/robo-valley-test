// @vitest-environment jsdom
// "/" shows the existing login UI. It must reuse the login page (no copy), keep /login working,
// keep the Sign up -> /join link, and never create a redirect loop.
import { cleanup, render, screen } from "@testing-library/react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { createSessionToken } from "../src/lib/session";

const SECRET = "unit-test-secret-unit-test-secret-1234";
const m = vi.hoisted(() => ({ query: vi.fn(), cookie: undefined as string | undefined, host: "app.techytree.in" }));
vi.mock("../src/lib/db", () => ({ pool: { query: m.query } }));
vi.mock("next/headers", () => ({
  cookies: async () => ({ get: (n: string) => (n === "rv_session" && m.cookie ? { name: n, value: m.cookie } : undefined) }),
  headers: async () => ({ get: (n: string) => (n.toLowerCase() === "host" ? m.host : null) }),
}));
vi.mock("next/navigation", () => ({
  redirect: (to: string) => { throw new Error("REDIRECT:" + to); },
  useRouter: () => ({ push: vi.fn(), replace: vi.fn(), refresh: vi.fn() }),
}));

import RootPage, { metadata as rootMetadata } from "../src/app/page";
import LoginPage, { metadata as loginMetadata } from "../src/app/login/page";
import DashboardHome from "../src/app/dashboard/page";
import JoinFlow from "../src/app/join/JoinFlow";
import { destinationFor } from "../src/lib/session";
import { hasPortalShell } from "../src/lib/portals/portalMap";

const row = (role: string) => ({
  id: "7", full_name: "Asha Rao", email: "asha@example.com", role, mobile: null, district: "Guntur", preferred_language: "English",
  age_category: "adult", email_verification: "email", created_at: "2026-10-01T00:00:00.000Z", profile: {}, consents: {},
});
const signInAs = (role: string) => {
  m.query.mockResolvedValue({ rows: [row(role)] });
  m.cookie = createSessionToken({ id: "7", role }, false, Date.now(), { SESSION_SECRET: SECRET } as never).token;
};

beforeEach(() => {
  vi.stubEnv("SESSION_SECRET", SECRET);
  m.cookie = undefined;
  m.host = "app.techytree.in";
  m.query.mockReset().mockResolvedValue({ rows: [] });
  vi.spyOn(console, "error").mockImplementation(() => {});
});
afterEach(() => { cleanup(); vi.unstubAllEnvs(); vi.restoreAllMocks(); });

describe("root route reuses the login page", () => {
  it("is literally the same page component and metadata as /login (nothing duplicated)", () => {
    expect(RootPage).toBe(LoginPage);
    expect(rootMetadata).toBe(loginMetadata);
  });

  it("an anonymous visitor to / sees the existing login form", async () => {
    render(await RootPage());
    expect(screen.getByRole("heading", { level: 1 }).textContent).toBe("Welcome back");
    expect(screen.getByLabelText(/Email address/)).toBeTruthy();
    expect(document.getElementById("login-password")).toBeTruthy();
    expect(screen.getByRole("button", { name: "Sign in" })).toBeTruthy();
    expect(screen.getByText(/Forgot password\?/)).toBeTruthy();
  });

  it("/login still renders the same login form", async () => {
    render(await LoginPage());
    expect(screen.getByRole("heading", { level: 1 }).textContent).toBe("Welcome back");
  });

  it("keeps \"Don't have an account? Sign up\" pointing to /join", async () => {
    render(await RootPage());
    expect(screen.getByText(/Don't have an account\?/)).toBeTruthy();
    expect(screen.getByRole("link", { name: "Sign up" }).getAttribute("href")).toBe("/join");
  });

  it("the signup page still links existing members to /login", () => {
    render(<JoinFlow />);
    expect(screen.getByRole("link", { name: "Sign in" }).getAttribute("href")).toBe("/login");
    expect(screen.getByRole("heading", { level: 1 }).textContent).toBe("Join the RoboValley Community");
  });
});

describe("no redirect loop", () => {
  it("a forged or invalid cookie is treated as signed out: / renders the form, it does not redirect", async () => {
    m.cookie = "not-a-real-token";
    render(await RootPage());
    expect(screen.getByRole("heading", { level: 1 }).textContent).toBe("Welcome back");
    expect(m.query).not.toHaveBeenCalled();
  });

  it("a valid cookie whose user no longer exists is signed out: / renders the form", async () => {
    signInAs("ST");
    m.query.mockResolvedValue({ rows: [] });
    render(await RootPage());
    expect(screen.getByRole("heading", { level: 1 }).textContent).toBe("Welcome back");
    expect(screen.queryByRole("status")).toBeNull(); // no banner for anyone
  });

  it.each(["ST", "PA", "TC", "SA", "MG", "ME", "TR", "AR", "KS", "FS", "SP", "IP", "admin"])(
    "a signed-in %s is redirected (server-side) from / and /login to their landing: no form, no banner",
    async (role) => {
      signInAs(role);
      const target = destinationFor(role);
      // a role portal (src/lib/portals/portalMap.ts): its dashboard on this app; the Student (until phase 6) and the admin: the website
      expect(target).toBe(hasPortalShell(role) ? "/dashboard" : "https://techytree.in/");
      await expect(RootPage()).rejects.toThrow("REDIRECT:" + target);
      await expect(LoginPage()).rejects.toThrow("REDIRECT:" + target);
    }
  );

  it("never shows the old \"already signed in\" banner to anybody", async () => {
    render(await RootPage());
    for (const t of [/You are signed in as/, /Go to the website/, /Sign out/]) expect(screen.queryByText(t)).toBeNull();
    expect(document.querySelector(".signed-in")).toBeNull();
  });

  it("if SITE_URL points at this very host the form is shown instead of redirecting (no loop)", async () => {
    vi.stubEnv("SITE_URL", "https://app.techytree.in/");
    signInAs("ST");
    render(await RootPage());
    expect(screen.getByRole("heading", { level: 1 }).textContent).toBe("Welcome back");
  });

  it("the only redirect from a protected page goes to /login (which renders), never back to /", async () => {
    await expect(DashboardHome()).rejects.toThrow("REDIRECT:/login");
    render(await LoginPage()); // /login for an anonymous visitor renders; it does not redirect
    expect(screen.getByRole("heading", { level: 1 }).textContent).toBe("Welcome back");
  });
});
