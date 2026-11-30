// @vitest-environment jsdom
// Signing in from a "contribute" button: the sign-in form goes back to /contribute (which routes by role) even for a reviewer, who
// otherwise always lands on the Admin Portal; any other return address keeps the reviewer's portal landing exactly as before.
import { cleanup, configure, render, screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

const h = vi.hoisted(() => ({ replace: vi.fn() }));
vi.mock("../src/lib/navigate", () => ({ hardNavigate: (to: string) => h.replace(to) }));
vi.mock("next/navigation", () => ({ useRouter: () => ({ replace: h.replace, refresh: vi.fn(), push: vi.fn() }) }));

import LoginForm from "../src/app/login/LoginForm";

configure({ asyncUtilTimeout: 10000 });
let answer: Record<string, unknown>;
beforeEach(() => {
  h.replace.mockReset();
  vi.stubGlobal("fetch", vi.fn(async () => new Response(JSON.stringify(answer), { status: 200, headers: { "content-type": "application/json" } })));
});
afterEach(() => { cleanup(); vi.unstubAllGlobals(); vi.restoreAllMocks(); });

async function signIn(returnTo?: string) {
  const user = userEvent.setup();
  render(<LoginForm returnTo={returnTo} />);
  await user.type(screen.getByLabelText(/Email address/), "someone@example.com");
  await user.type(document.getElementById("login-password") as HTMLInputElement, "correct horse");
  await user.click(screen.getByRole("button", { name: /Sign in/ }));
  await vi.waitFor(() => expect(h.replace).toHaveBeenCalled());
  return h.replace.mock.calls[0][0] as string;
}

describe("sign-in from a contribute button", () => {
  it("a moderator goes back to /contribute (it sends them on to Moderation for the sector), not to the portal", async () => {
    answer = { success: true, reviewer: true, redirectTo: "/moderation" };
    expect(await signIn("/contribute?sector=education")).toBe("/contribute?sector=education");
  });
  it("an administrator and a member go back to /contribute too", async () => {
    answer = { success: true, redirectTo: "https://site.example.test/" };
    expect(await signIn("/contribute?sector=education&field=lab-robots")).toBe("/contribute?sector=education&field=lab-robots");
  });
  it("any other return address: a reviewer still lands on the portal, a member on the address (unchanged)", async () => {
    answer = { success: true, reviewer: true, redirectTo: "/moderation" };
    expect(await signIn("https://site.example.test/contribute-now/?sector=education")).toBe("/moderation");
    cleanup(); h.replace.mockReset();
    answer = { success: true, redirectTo: "https://site.example.test/" };
    expect(await signIn("https://site.example.test/contribute-now/?sector=education")).toBe("https://site.example.test/contribute-now/?sector=education");
  });
});
