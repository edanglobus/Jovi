import { describe, expect, it } from "vitest";
import type { Calendar } from "./contract/jobs";
import { dayPieces } from "./day-pieces";

const job = (id: string, start: string, minutes: number, status = "accepted") => ({
  id,
  techId: "d",
  start: `2027-01-05T${start}:00.000Z`,
  minutes,
  status,
});
const read = (...jobs: object[]) => ({ jobs }) as unknown as Calendar;
const DAY = { day: "2027-01-05", timeZone: "UTC" };

describe("dayPieces", () => {
  it("places each job on the 24 hours, in the color of its step, and who is late in red", () => {
    const pieces = dayPieces(
      DAY,
      read(job("1", "06:00", 60), job("2", "12:00", 120, "arrived"), job("3", "18:00", 60)),
      new Set(["3"]),
    );
    expect(pieces.map(({ id, start, color }) => [id, start, color])).toEqual([
      ["1", 25, "accepted"],
      ["2", 50, "arrived"],
      ["3", 75, "late"],
    ]);
    expect(pieces[1]?.width).toBeCloseTo(8.33, 1);
  });

  it("cuts a job at midnight, and leaves out a canceled one and nothing read", () => {
    const pieces = dayPieces(
      DAY,
      read(job("1", "23:00", 180), job("2", "08:00", 60, "canceled")),
      new Set(),
    );
    expect(pieces).toHaveLength(1);
    expect((pieces[0]?.start ?? 0) + (pieces[0]?.width ?? 0)).toBeCloseTo(100);
    expect(dayPieces(DAY, null, new Set())).toEqual([]);
  });
});
