// Spec: agent-os/specs/2026-12-28-1400-servlex-look, "New job on the web" and "New job on the phone" (When)
import { describe, expect, it } from "vitest";
import { pickedWhen, whenTimes } from "./new-job-when";

const NY = "America/New_York";
const NOON = new Date("2026-12-24T17:00:00.000Z");
const NOW = { when: "now", scheduledAt: null } as const;

describe("the times New job offers", () => {
  it("Given noon, then 4:00 PM today and 8:00 AM tomorrow, in the business's zone", () => {
    expect(whenTimes(NOW, NOON, NY)).toEqual([
      { value: "today", scheduledAt: "2026-12-24T21:00:00.000Z" },
      { value: "tomorrow", scheduledAt: "2026-12-25T13:00:00.000Z" },
    ]);
  });

  it("Given 4:00 PM is past, then only tomorrow", () => {
    const times = whenTimes(NOW, new Date("2026-12-24T21:00:00.000Z"), NY);

    expect(times.map(({ value }) => value)).toEqual(["tomorrow"]);
  });

  it("Given another time is picked, then it is one of them, in its place, and the picked one", () => {
    const part = { when: "scheduled", scheduledAt: "2026-12-24T23:30:00Z" } as const;
    const times = whenTimes(part, NOON, NY);

    expect(times.map(({ value }) => value)).toEqual(["today", "picked", "tomorrow"]);
    expect(pickedWhen(times, part)).toBe("picked");
  });

  it("Given one of the usual times is picked, then it is there once", () => {
    const part = { when: "today", scheduledAt: "2026-12-24T21:00:00Z" } as const;
    const times = whenTimes(part, NOON, NY);

    expect(times).toHaveLength(2);
    expect(pickedWhen(times, part)).toBe("today");
  });

  it("Given now, or a later time not picked yet, then now, or none", () => {
    const times = whenTimes(NOW, NOON, NY);

    expect(pickedWhen(times, NOW)).toBe("now");
    expect(pickedWhen(times, { when: "scheduled", scheduledAt: null })).toBeNull();
  });
});
