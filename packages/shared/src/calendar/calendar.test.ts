// Spec: agent-os/specs/2026-12-14-2350-web-calendar (Shared calendar time). The phone's own
// calendar.test.ts stays where it is and must pass unchanged once the phone file re-exports.
import { describe, expect, it } from "vitest";
import type { CalendarJob } from "../contract/jobs";
import {
  businessClock,
  daysBetween,
  lanes,
  nowLine,
  placeBlock,
  shiftDay,
  shownStart,
} from "./index";

const CHICAGO = "America/Chicago";

const job = (id: string, parts: Partial<CalendarJob> = {}): CalendarJob => ({
  id: `0193b6a0-7c00-7000-8000-0000000000${id}`,
  status: "accepted",
  urgent: false,
  techId: null,
  jobType: { name: "Car lockout", icon: "car" },
  address: "1 Main St",
  start: "2026-12-11T16:00:00.000Z",
  minutes: 60,
  quotedPriceCents: null,
  offeredTo: 0,
  customerName: null,
  lateSince: null,
  techPhone: null,
  ...parts,
});

describe("shared calendar time", () => {
  it("Given a job starting 2026-12-11 23:30 in America/Chicago, when it is placed on 2026-12-11, then it starts at minute 1410 of that day, not on the next day", () => {
    // 23:30 in Chicago (UTC-6) is 05:30 UTC on the 12th.
    const late = job("c1", { start: "2026-12-12T05:30:00.000Z", minutes: 45 });

    const placed = placeBlock(late, "2026-12-11", CHICAGO);

    expect(placed).toEqual({ startMinute: 1410, minutes: 45 });
    expect(businessClock(new Date(late.start), CHICAGO).day).toBe("2026-12-11");
  });

  it("Given the business clock, when now is read, then the now line and arrows follow the business day", () => {
    const at = new Date("2026-12-15T20:40:00Z");

    expect(nowLine(at, "2026-12-15", CHICAGO)).toBe(14 * 60 + 40);
    expect(nowLine(at, "2026-12-16", CHICAGO)).toBeNull();
    expect(shiftDay("2026-12-15", "day", -1)).toBe("2026-12-14");
  });

  it("Given two jobs of one column that overlap in time, when lanes are worked out, then each gets its own lane and both share the width; touching jobs (one ends 10:00, next starts 10:00) share one lane", () => {
    const overlapping = lanes(
      [
        job("c1", { start: "2026-12-11T16:00:00.000Z", minutes: 60 }),
        job("c2", { start: "2026-12-11T16:30:00.000Z", minutes: 60 }),
      ],
      "2026-12-11",
      CHICAGO,
    );
    const touching = lanes(
      [
        job("c3", { start: "2026-12-11T15:00:00.000Z", minutes: 60 }),
        job("c4", { start: "2026-12-11T16:00:00.000Z", minutes: 60 }),
      ],
      "2026-12-11",
      CHICAGO,
    );

    expect([...overlapping.values()]).toEqual([
      { lane: 0, of: 2 },
      { lane: 1, of: 2 },
    ]);
    expect([...touching.values()]).toEqual([
      { lane: 0, of: 1 },
      { lane: 0, of: 1 },
    ]);
  });

  // Moved from the phone's calendar.test.ts with its old grid (B506).
  it("given two jobs of one day that overlap, when the week draws, then they sit side by side; a later one gets the full width", () => {
    const found = lanes(
      [
        job("c1", { start: "2026-12-14T15:00:00.000Z", minutes: 60 }),
        job("c2", { start: "2026-12-14T15:30:00.000Z", minutes: 30 }),
        job("c3", { start: "2026-12-14T17:00:00.000Z", minutes: 30 }),
      ],
      "2026-12-14",
      "America/New_York",
    );

    expect([...found.entries()].map(([id, place]) => [id.slice(-2), place])).toEqual([
      ["c1", { lane: 0, of: 2 }],
      ["c2", { lane: 1, of: 2 }],
      ["c3", { lane: 0, of: 1 }],
    ]);
  });

  it("Given the shared package door, when the calendar time code is imported from `@jovi/shared`, then it is exported there", async () => {
    const shared = await import("../index");

    expect(typeof shared.placeBlock).toBe("function");
    expect(typeof shared.lanes).toBe("function");
  });
});

// Spec: agent-os/specs/2026-12-25-2100-closed-early-near-addresses (B627). The same rule is in jobs.shown_start.
describe("where a job stands", () => {
  const plannedStart = "2026-12-27T16:00:00.000Z";
  const closedAt = "2026-12-24T22:00:00.000Z";

  it.each([
    ["an earlier", closedAt],
    ["a later", "2026-12-28T16:00:00.000Z"],
  ])(
    "Given a job done on %s day, then it stands at its close and keeps its planned start",
    (_, closed) => {
      const shown = shownStart({ status: "done", plannedStart, closedAt: closed }, CHICAGO);

      expect(shown).toEqual({ start: closed, plannedStart });
    },
  );

  it("Given a job done on its planned day, then it stands at its close, with no other day to tell", () => {
    const closed = "2026-12-27T12:00:00.000Z";

    expect(shownStart({ status: "done", plannedStart, closedAt: closed }, CHICAGO)).toEqual({
      start: closed,
    });
  });

  it.each([
    ["at 4:12 PM", "2026-12-27T22:12:00.000Z", 15 * 60 + 12],
    ["just after midnight", "2026-12-27T06:10:00.000Z", 0],
  ])(
    "Given a one hour job closed %s, then its block ends there, on that day",
    (_, start, startMinute) => {
      const block = placeBlock(job("d1", { status: "done", start }), "2026-12-27", CHICAGO);

      expect(block).toEqual({ startMinute, minutes: 60 });
    },
  );

  it.each([
    ["canceled early", "canceled", closedAt],
    ["still open", "accepted", null],
  ] as const)("Given a job %s, then it stands at its planned start", (_, status, closed) => {
    const shown = shownStart({ status, plannedStart, closedAt: closed }, CHICAGO);

    expect(shown).toEqual({ start: plannedStart });
  });

  it("Given two days, then the days between them are counted, also where a clock changes", () => {
    expect(daysBetween("2026-12-18", "2026-12-20")).toBe(2);
    expect(daysBetween("2026-03-07", "2026-03-09")).toBe(2);
    expect(daysBetween("2026-12-31", "2027-01-01")).toBe(1);
  });
});
