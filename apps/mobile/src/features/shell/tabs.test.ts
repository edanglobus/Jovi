// Spec: agent-os/specs/2026-12-23-0038-phone-shell-v4 (Tabs in the app)
import { describe, expect, it } from "vitest";
import { APP_TABS } from "./tabs";

describe("tabs", () => {
  it("Given an owner or a tech, when the tabs show, then they are Today, Jobs, Money and Me, each with its icon (one list, no role input)", () => {
    expect(APP_TABS).toEqual([
      { id: "today", icon: "home" },
      { id: "jobs", icon: "briefcase" },
      { id: "money", icon: "wallet" },
      { id: "me", icon: "user" },
    ]);
  });
});
