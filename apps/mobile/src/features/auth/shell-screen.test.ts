// The phone's screen choice. How the session store moves between these states:
// packages/shared/src/auth/session.test.ts.
import { describe, expect, it } from "vitest";
import { screenFor } from "./shell-screen";

describe("screenFor", () => {
  it("Given the saved session is still being read, when the app opens, then it shows loading", () => {
    expect(screenFor({ status: "loading" })).toBe("loading");
  });

  it("Given no saved session or a sign out, when the shell picks a screen, then the person sees Welcome", () => {
    expect(screenFor({ status: "signed_out" })).toBe("welcome");
  });

  it("Given a signed-in person, when the shell picks a screen, then the person sees the tabs, the same for owner and tech", () => {
    const session = { accessToken: "fake-access-token", userId: "user-1" };
    expect(screenFor({ status: "signed_in", session })).toBe("tabs");
    // Which tabs, the same for every role: shell/tabs.test.ts
  });
});
