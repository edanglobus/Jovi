import { describe, expect, it } from "vitest";
import { changeSubject, changeWords } from "./admin-change";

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

  it("given a plan or a switch, when it is put in words, then only what differs is there, and the subject only names it (B848)", () => {
    const line = (key: string, on: boolean, month_limit: number | null = null) => ({
      ...{ key, on, month_limit },
    });
    const solo = (features: object[], rest = {}) => ({
      ...{ name: "Solo", visible: false, price_cents: null, features },
      ...rest,
    });
    const plan = (before: object, after: object) => ({ what: "plan.solo", before, after });
    const changes = [
      plan(
        solo([line("texts", true, 5), line("emails", true), line("hologram", true)]),
        solo([line("texts", true, 50), line("emails", true), line("photos", false)], {
          ...{ name: "Solo plus", visible: true, price_cents: 4900 },
        }),
      ),
      plan(solo([], { visible: true, price_cents: 100 }), solo([line("texts", false)])),
      plan(solo([]), solo([line("texts", false)])),
      {
        what: "feature.photos",
        before: { paused: true, day_limit: null },
        after: { paused: false, day_limit: null },
      },
    ];

    expect(changes.map(changeWords)).toEqual([
      "the plan solo: its name is Solo plus; owners see it; it costs $49.00 a month; Texting is on, 50 a month",
      "the plan solo: it is hidden from owners; it has no price",
      "the plan solo: it gives the same as before",
      "Photos is on",
    ]);
    expect(changes.map(changeSubject)).toEqual([
      "the plan solo changed",
      "the plan solo changed",
      "the plan solo changed",
      "Photos changed",
    ]);
  });

  it("Given a pause, when it is put in words, then the number a day is there only when it changed too (B848)", () => {
    const pause = (before: number | null, after: number | null) =>
      changeWords({
        what: "feature.address_search",
        before: { paused: false, day_limit: before },
        after: { paused: true, day_limit: after },
      });

    expect([pause(2000, 3000), pause(2000, 2000), pause(null, null)]).toEqual([
      "Address search is paused; its number is 3000 a day",
      "Address search is paused",
      "Address search is paused",
    ]);
  });

  it("given a change this version can't read, when it is put in words, then only its name is there", () => {
    expect(changeWords({ what: "plan.solo", before: {}, after: { name: "x" } })).toBe(
      "plan.solo changed",
    );
    expect(changeWords(own({ ends_at: "no time" }))).toBe("business_feature.texts changed");
  });
});
