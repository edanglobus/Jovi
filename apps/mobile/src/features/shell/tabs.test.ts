import { describe, expect, it } from "vitest";
import { APP_TABS } from "./tabs";

describe("tabs", () => {
  it("Given an owner or a tech, when the tabs show, then they are Today, Jobs, Money and Me (one list, no role input)", () => {
    expect(APP_TABS).toEqual(["today", "jobs", "money", "me"]);
  });
});
