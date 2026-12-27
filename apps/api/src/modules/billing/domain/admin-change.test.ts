import { describe, expect, it } from "vitest";
import { changeWords } from "./admin-change";

const own = (after: object) => ({
  what: "business_feature.texts",
  before: { choice: "plan", on: false, month_limit: null, ends_at: null },
  after: { choice: "on", on: true, month_limit: 50, ends_at: null, ...after },
});

describe("changeWords (B681)", () => {
  it("given a change, when it is put in words, then it says what it is now, in UTC", () => {
    expect([
      changeWords({
        what: "business.plan",
        before: { plan: "early_access" },
        after: { plan: "solo" },
      }),
      changeWords(own({ ends_at: "2030-01-01T02:00:00.123456+02:00" })),
      changeWords(own({ choice: "off", on: false, month_limit: null })),
      changeWords(own({ choice: "plan", month_limit: 500 })),
    ]).toEqual([
      "the plan is solo",
      "Texting is on, 50 a month, until 2030-01-01 00:00 UTC",
      "Texting is off",
      "Texting is on, 500 a month, as its plan says",
    ]);
  });

  it("given a change this version can't read, when it is put in words, then only its name is there", () => {
    expect(changeWords({ what: "plan.solo", before: {}, after: { name: "x" } })).toBe(
      "plan.solo changed",
    );
    expect(changeWords(own({ ends_at: "no time" }))).toBe("business_feature.texts changed");
  });
});
