// B458 acceptance, "Expected": pure sums. The usual pay is taken off before (the use case asks the
// ledger's door), so a booked job comes in with what the business keeps, null without a price.
// Spec: agent-os/specs/2026-12-23-0004-owner-insights-api
import { describe, expect, it } from "vitest";
import { addBooked } from "./expected";

describe("addBooked", () => {
  it("given booked jobs with and without a quoted price, then expected adds only those with one and says how many", () => {
    const { expected } = addBooked({
      keptCents: 100000,
      throughDay: 22,
      lastDay: 31,
      booked: [
        { day: 28, keptCents: 13000 },
        { day: 29, keptCents: null },
        { day: 30, keptCents: 5000 },
      ],
    });

    expect(expected).toEqual({ keptCents: 118000, jobsAdded: 2, jobsWithoutPrice: 1 });
  });

  it("given a booked job whose time passed on the 20th and today is the 22nd, then the booked line adds it today", () => {
    const { bookedLine } = addBooked({
      keptCents: 100000,
      throughDay: 22,
      lastDay: 24,
      booked: [
        { day: 20, keptCents: 2000 },
        { day: 24, keptCents: 3000 },
      ],
    });

    expect(bookedLine).toEqual([
      { day: 22, keptCents: 102000 },
      { day: 23, keptCents: 102000 },
      { day: 24, keptCents: 105000 },
    ]);
  });
});
