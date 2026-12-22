// Spec: agent-os/specs/2026-12-14-2355-schedule-time (Business time)
import { readFileSync } from "node:fs";
import { describe, expect, it } from "vitest";
import * as shared from "../index";
import { businessClock, businessTimeToUtc } from "./index";

const NY = "America/New_York";

describe("businessTimeToUtc", () => {
  it("Given 2026-12-15 09:00 in America/New_York, when it is turned into UTC, then it is 2026-12-15T14:00:00.000Z, and businessClock gives back the same day and minute", () => {
    const at = businessTimeToUtc("2026-12-15", 9 * 60, NY);

    expect(at.toISOString()).toBe("2026-12-15T14:00:00.000Z");
    expect(businessClock(at, NY)).toEqual({ day: "2026-12-15", minute: 9 * 60 });
  });

  it("Given a time that does not exist on a spring-forward day (2027-03-14 02:30, America/New_York), when it is turned into UTC, then it moves forward to 03:30 local", () => {
    const at = businessTimeToUtc("2027-03-14", 2 * 60 + 30, NY);

    expect(businessClock(at, NY)).toEqual({ day: "2027-03-14", minute: 3 * 60 + 30 });
    expect(at.toISOString()).toBe("2027-03-14T07:30:00.000Z");
  });

  it("Given a time that happens twice on a fall-back day (2027-11-07 01:30, America/New_York), when it is turned into UTC, then the first one (EDT, 05:30Z) is used", () => {
    const at = businessTimeToUtc("2027-11-07", 60 + 30, NY);

    expect(at.toISOString()).toBe("2027-11-07T05:30:00.000Z");
  });
});

// Spec: agent-os/specs/2026-12-15-0555-web-insights (Month). Moved down from the phone so the web
// uses the same months; read through the package door.
describe("monthChoices and monthBounds", () => {
  it("Given the answer's month 2026-12, when the month chip opens, then it offers December 2026 and the 11 months before it, newest first", () => {
    const current = "2026-12";

    const choices = shared.monthChoices(current);

    expect(choices).toEqual([
      "2026-12",
      "2026-11",
      "2026-10",
      "2026-09",
      "2026-08",
      "2026-07",
      "2026-06",
      "2026-05",
      "2026-04",
      "2026-03",
      "2026-02",
      "2026-01",
    ]);
  });

  it("Given month 2026-11 in America/Chicago, when it is read as UTC bounds, then `from` is 2026-11-01T05:00:00.000Z and `to` 2026-12-01T06:00:00.000Z", () => {
    const month = "2026-11";

    const bounds = shared.monthBounds(month, "America/Chicago");

    expect(bounds).toEqual({ from: "2026-11-01T05:00:00.000Z", to: "2026-12-01T06:00:00.000Z" });
  });

  it("Given `monthChoices` and `monthBounds` in `@jovi/shared`, when the phone's insights and history use them, then their tests still pass (moved, not copied)", () => {
    const phone = (path: string) =>
      readFileSync(
        new URL(`../../../../apps/mobile/src/features/${path}`, import.meta.url),
        "utf8",
      );

    const insights = phone("insights/insights.ts");
    const history = phone("history/history.ts");

    expect(insights).not.toMatch(/function monthChoices\b|const monthChoices\b/);
    expect(history).not.toMatch(/function monthBounds\b|const monthBounds\b|function monthStart\b/);
    expect(insights).toMatch(/monthChoices[^;]*from "@jovi\/shared"/s);
    expect(history).toMatch(/monthBounds[^;]*from "@jovi\/shared"/s);
  });
});

// Spec: agent-os/specs/2026-12-15-1050-compare-months (Months). Compare periods offers two years.
describe("monthChoices count", () => {
  it("Given the business's current month 2026-12, when a month chip opens, then it offers December 2026 and the 23 months before it, newest first", () => {
    const current = "2026-12";

    const choices = shared.monthChoices(current, 24);

    expect(choices).toHaveLength(24);
    expect(choices.slice(0, 3)).toEqual(["2026-12", "2026-11", "2026-10"]);
    expect(choices.slice(-3)).toEqual(["2025-03", "2025-02", "2025-01"]);
    expect(choices).toContain("2025-12");
  });

  it("Given `monthChoices` with no count, when the phone and This month use it, then they still get 12 months", () => {
    const current = "2026-12";

    const choices = shared.monthChoices(current);

    expect(choices).toHaveLength(12);
    expect(choices.at(-1)).toBe("2026-01");
  });

  // Spec: agent-os/specs/2026-12-23-0004-owner-insights-api (Against the month before).
  it("given a month before the year 1000, then the months before it keep a 4 digit year", () => {
    const choices = shared.monthChoices("1000-02", 3);

    expect(choices).toEqual(["1000-02", "1000-01", "0999-12"]);
  });
});
