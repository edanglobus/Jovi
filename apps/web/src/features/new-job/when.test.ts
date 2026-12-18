// Spec: agent-os/specs/2026-12-18-0900-web-new-job-drawer (When, B81): the picked time is the
// business's wall time, never the browser's.
import { describe, expect, it } from "vitest";
import { inputMinimum, inputValue, scheduledAtFromInput } from "./when";

const CHICAGO = "America/Chicago";

describe("When (B81)", () => {
  it("Given Pick date & time and a business in America/Chicago, when 2026-12-19 14:00 is picked, then scheduledAt is 2026-12-19T20:00:00.000Z", () => {
    const scheduledAt = scheduledAtFromInput("2026-12-19T14:00", CHICAGO);

    expect(scheduledAt).toBe("2026-12-19T20:00:00.000Z");
    expect(inputValue("2026-12-19T20:00:00.000Z", CHICAGO)).toBe("2026-12-19T14:00");
  });

  it("Given an empty or broken input, when it is read, then no time is picked", () => {
    expect(scheduledAtFromInput("", CHICAGO)).toBeNull();
    expect(scheduledAtFromInput("tomorrow", CHICAGO)).toBeNull();
  });

  it("Given the business's now, when the picker shows, then it starts no earlier than now there", () => {
    expect(inputMinimum(new Date("2026-12-18T15:07:00Z"), CHICAGO)).toBe("2026-12-18T09:07");
  });
});
