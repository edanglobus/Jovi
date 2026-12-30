// Spec: agent-os/specs/2026-12-26-1515-lost-answer-sign-up (B732), "Words": the phone's Email code and
// New password, on the real routes.
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { bad, fakeRoutes, leave, open, start } from "../../../test/screen.fake";
import EmailCodeRoute from "../../app/(auth)/email-code";
import NewPasswordRoute from "../../app/(auth)/new-password";
import { emailLoginDraft } from "./email-login-draft";

vi.mock("react", async () => (await import("../../../test/screen.fake")).react());
vi.mock("react-native", async () => (await import("../../../test/screen.fake")).reactNative());
vi.mock("react-native-safe-area-context", async () =>
  (await import("../../../test/screen.fake")).safeArea(),
);
vi.mock("@jovi/ui", async () => (await import("../../../test/screen.fake")).ui());
vi.mock("expo-router", async () => (await import("../../../test/screen.fake")).expoRouter());
vi.mock("../brand", () => ({ AppLogo: "AppLogo", Mascot: "Mascot" }));
vi.mock("expo-status-bar", () => ({ StatusBar: "StatusBar" }));
vi.mock("../appearance", () => ({ useIsNewLook: () => false }));
vi.mock("./device-storage", () => ({ deviceStorage: {} }));
vi.mock("./app-auth", async () => {
  const { auth } = await import("../../../test/screen.fake");
  return {
    ...(await auth()),
    deviceId: { get: async () => null },
    sessionAdopter: { adoptSession: async () => true },
  };
});

const LOST_LINE =
  "We can't tell if your password was saved. Go back and log in with it. If that doesn't work, ask for a new code.";
const NOW = "2026-12-26T15:00:00.000Z";
const PASSWORD = "blue-van-keys-42";

let api: ReturnType<typeof fakeRoutes>;

beforeEach(async () => {
  await start(NOW);
  api = fakeRoutes({
    signUp: () => bad("service_unavailable"),
    confirmPasswordReset: () => bad("service_unavailable"),
  });
});
afterEach(async () => {
  emailLoginDraft.clear();
  await leave();
  vi.useRealTimers();
});

/** The code is typed and Create account pressed. */
async function signUpWith(email: string) {
  const details = { name: "Dani Levi", email, phone: null, password: PASSWORD };
  emailLoginDraft.set({ kind: "sign_up", details, sentAt: new Date(NOW) });
  const page = await open(EmailCodeRoute);
  await page.typeCode("482917");
  await page.press("Create account");
  return page;
}

/** The code and the new password are typed and Save and log in pressed. */
async function resetWith(name: string) {
  emailLoginDraft.set({ kind: "reset", name, sentAt: new Date(NOW) });
  const page = await open(NewPasswordRoute);
  await page.typeCode("482917");
  await page.type("New password", PASSWORD);
  await page.press("Save and log in");
  return page;
}

const steps = [
  ["a sign up", signUpWith, "signUp", "Create account"],
  ["a reset", resetWith, "confirmPasswordReset", "Save and log in"],
] as const;

describe("a lost answer (B732)", () => {
  it.each(steps)(
    "Given %s whose answer is lost, then the phone says the same line, above the button",
    async (_step, finish, route, button) => {
      const page = await finish("dani@example.com");

      const words = page.words();
      expect(api.asked(route)).toHaveLength(1);
      expect(words).toContain(LOST_LINE);
      expect(words.indexOf(LOST_LINE)).toBeLessThan(words.lastIndexOf(button));
    },
  );

  it.each(steps)(
    "Given the line for a lost answer (%s), then it never says whether the email has an account",
    async (_step, finish) => {
      const notes = [];
      for (const email of ["dani@example.com", "nobody@example.com"]) {
        const page = await finish(email);
        notes.push(page.parts("FormNote").filter(({ tone }) => tone === "error"));
      }

      const lines = notes.map((shown) => shown.map(({ children }) => children));
      expect(lines).toEqual([[LOST_LINE], [LOST_LINE]]);
      expect(lines.flat().join(" ")).not.toMatch(/account|registered|unknown|already|no such/i);
    },
  );

  it.each(steps)(
    "Given %s whose answer is lost, then the code boxes are not red",
    async (_step, finish) => {
      const page = await finish("dani@example.com");

      expect(page.parts("CodeBoxes")).toEqual([expect.objectContaining({ hasError: false })]);
    },
  );

  it("Given a sign up with a wrong code, then the code boxes are red", async () => {
    api = fakeRoutes({ signUp: () => bad("code_invalid") });

    const page = await signUpWith("dani@example.com");

    expect(page.parts("CodeBoxes")).toEqual([expect.objectContaining({ hasError: true })]);
  });
});

// Spec: agent-os/specs/2026-12-26-2050-reset-saved-words (B744), "Words".
describe("a reset that saved the password says so (B744)", () => {
  const SAVED_LINE =
    "Your password is saved, but we couldn't log you in. Go back and log in with it.";

  it("Given a reset that the API answers with `password_saved`, then the phone says the same line above the button, and the code boxes are not red", async () => {
    api = fakeRoutes({ confirmPasswordReset: () => bad("password_saved", 503) });

    const page = await resetWith("dani@example.com");

    const words = page.words();
    expect(api.asked("confirmPasswordReset")).toHaveLength(1);
    expect(words).toContain(SAVED_LINE);
    expect(words.indexOf(SAVED_LINE)).toBeLessThan(words.lastIndexOf("Save and log in"));
    expect(page.parts("CodeBoxes")).toEqual([expect.objectContaining({ hasError: false })]);
  });

  it('Given a reset that the API answers with `auth_unavailable`, then phone says "We couldn\'t finish. Try again.", never that the password is saved', async () => {
    api = fakeRoutes({ confirmPasswordReset: () => bad("auth_unavailable", 503) });

    const page = await resetWith("dani@example.com");

    const words = page.words();
    expect(words).toContain("We couldn't finish. Try again.");
    expect(words).not.toContain("password is saved");
  });
});
