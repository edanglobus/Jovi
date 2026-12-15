// Spec: agent-os/specs/2026-12-14-2355-schedule-time (Business time)
import { describe, expect, it } from "vitest";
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
