// Spec: agent-os/specs/2026-12-23-1932-calendar-empty-slot (B536), the slot math. The page:
// calendar-slot.dom.test.tsx.
import { describe, expect, it } from "vitest";
import { freeHalfHours, halfHoursAhead } from "./slot";

const at = (minute: number) => ({ startMinute: minute, scheduledAt: "2026-12-23T00:00:00.000Z" });
const minutes = (all: { startMinute: number }[]) => all.map((one) => one.startMinute);
const dayOf = (from: string) => ({ from, timeZone: "America/Chicago" });

describe("calendar slot math (B536)", () => {
  it("Given a half hour that starts now, when the slots are worked out, then it is none and the next one is", () => {
    const now = new Date("2026-12-22T20:30:00.000Z");

    const ahead = halfHoursAhead(dayOf("2026-12-22"), { from: 14, to: 16 }, now);

    expect(ahead).toEqual([
      { startMinute: 900, scheduledAt: "2026-12-22T21:00:00.000Z" },
      { startMinute: 930, scheduledAt: "2026-12-22T21:30:00.000Z" },
    ]);
  });

  it("Given the hour the clocks skip, when the slots are worked out, then its half hours are none", () => {
    const now = new Date("2027-03-13T12:00:00.000Z");

    const ahead = halfHoursAhead(dayOf("2027-03-14"), { from: 1, to: 4 }, now);

    expect(minutes(ahead)).toEqual([60, 90, 180, 210]);
  });

  it("Given a grid to midnight, when the slots are worked out, then the last one starts at 11:30 PM that day", () => {
    const now = new Date("2026-12-22T12:00:00.000Z");

    const last = halfHoursAhead(dayOf("2026-12-22"), { from: 8, to: 24 }, now).at(-1);

    expect(last).toEqual({ startMinute: 1410, scheduledAt: "2026-12-23T05:30:00.000Z" });
  });

  it("Given a job that ends or starts on a slot's edge, when the slots are worked out, then only the half hours it is in are taken", () => {
    const halfHours = [780, 810, 840, 870].map(at);

    expect(minutes(freeHalfHours(halfHours, [{ startMinute: 810, minutes: 30 }]))).toEqual([
      780, 840, 870,
    ]);
    expect(minutes(freeHalfHours(halfHours, [{ startMinute: 809, minutes: 32 }]))).toEqual([870]);
  });
});
