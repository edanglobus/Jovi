// Spec: agent-os/specs/2026-12-25-1700-qa-form-fixes (B625), first 2026-12-18-0900-web-new-job-drawer
// (When, B81): the picked time is the business's wall time, never the browser's.
import { describe, expect, it } from "vitest";
import { timeOptions } from "../ui";
import { dayTimeOf, noDayTime, scheduledAtOf } from "./when";

const CHICAGO = "America/Chicago";

describe("When (B81)", () => {
  it("Given a business in America/Chicago, when 2026-12-19 2:00 PM is picked, then scheduledAt is 2026-12-19T20:00:00.000Z, and it reads back the same", () => {
    const picked = { day: "2026-12-19", minute: 14 * 60 };

    expect(scheduledAtOf(picked, CHICAGO)).toBe("2026-12-19T20:00:00.000Z");
    expect(dayTimeOf("2026-12-19T20:00:00.000Z", CHICAGO)).toEqual(picked);
  });

  it("Given only a day or only a time, when it is read, then no time is picked", () => {
    expect(scheduledAtOf(noDayTime, CHICAGO)).toBeNull();
    expect(scheduledAtOf({ day: "2026-12-19", minute: null }, CHICAGO)).toBeNull();
    expect(scheduledAtOf({ day: "", minute: 60 }, CHICAGO)).toBeNull();
  });
});

describe("The times to pick (B625)", () => {
  it("Given a later day, then every quarter hour is there, from the morning on, the night last", () => {
    const options = timeOptions(null);

    expect(options).toHaveLength(96);
    expect(options[0]).toEqual({ value: "360", label: "6:00 AM", group: "Morning" });
    expect(options.at(-1)?.label).toBe("5:45 AM");
  });

  it("Given today at 2:07 PM, then the first time is 2:15 PM, and a picked 2:05 PM stays in the list", () => {
    expect(timeOptions(null, 847)[0]?.label).toBe("2:15 PM");
    expect(timeOptions(845, 847)[0]?.label).toBe("2:05 PM");
  });
});
