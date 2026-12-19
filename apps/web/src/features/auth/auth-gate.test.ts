// Spec: agent-os/specs/2026-12-14-2205-web-login (Owners only). The root guard's choice per page and path.
import { describe, expect, it } from "vitest";
import { gateFor, LOG_IN_PATH } from "./auth-gate";

describe("gateFor", () => {
  it("Given a signed-out person, when they open any owner page, then they go to log in", () => {
    expect(gateFor("log_in", "/")).toBe("to_log_in");
    expect(gateFor("log_in", LOG_IN_PATH)).toBe("show");
  });

  it("Given a signed-in owner, when they open log in, then they go to the home page", () => {
    expect(gateFor("owner", LOG_IN_PATH)).toBe("to_home");
    expect(gateFor("owner", "/")).toBe("show");
  });

  it("Given a tech, when they open any page, then they see use the phone app", () => {
    expect(gateFor("use_phone_app", "/")).toBe("use_phone_app");
    expect(gateFor("use_phone_app", LOG_IN_PATH)).toBe("use_phone_app");
  });

  it("Given the tab's session is still being read, when a page opens, then nothing shows yet", () => {
    expect(gateFor("loading", "/")).toBe("wait");
  });
});
