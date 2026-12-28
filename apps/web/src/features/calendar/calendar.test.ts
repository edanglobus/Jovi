// Spec: agent-os/specs/2026-12-14-2350-web-calendar (Day grid, Day and now, Live, States,
// Permissions) and agent-os/specs/2026-12-23-1500-web-calendar-v4 (titles). Page logic in plain .ts,
// tested in node.
import type { Calendar, CalendarJob } from "@jovi/shared";
import { describe, expect, it, vi } from "vitest";
import { dayView, weekView } from "./blocks";
import {
  askedDay,
  businessToday,
  CALENDAR_REFRESH_MS,
  calendarState,
  dayColumns,
  dayTitle,
  gridHours,
  refreshEvery,
  toolbarTitle,
  weekTitle,
} from "./calendar";

const CHICAGO = "America/Chicago";
const CARLOS = "0193b6a0-7c00-7000-8000-0000000000a1";
const DANI = "0193b6a0-7c00-7000-8000-0000000000a2";

const job = (parts: Partial<CalendarJob> = {}): CalendarJob => ({
  id: "0193b6a0-7c00-7000-8000-0000000000c1",
  status: "accepted",
  urgent: false,
  techId: DANI,
  jobType: { name: "Car lockout", icon: "car" },
  address: "1 Main St",
  start: "2026-12-11T16:00:00.000Z", // 10:00 in Chicago
  minutes: 60,
  quotedPriceCents: null,
  offeredTo: 0,
  customerName: null,
  lateSince: null,
  techPhone: null,
  ...parts,
});

const calendar = (jobs: CalendarJob[] = []): Calendar => ({
  timeZone: CHICAGO,
  from: "2026-12-11",
  days: 1,
  techs: [
    { id: CARLOS, name: "Carlos" },
    { id: DANI, name: "Dani" },
  ],
  jobs,
});

// Spec: agent-os/specs/2026-12-25-2100-closed-early-near-addresses (B627)
it("Given a job done before its planned day, then its block says that day in its gray line", () => {
  const early = job({ status: "done", plannedStart: "2026-12-14T16:00:00.000Z" });
  const now = new Date("2026-12-11T20:00:00.000Z");
  const seen = { calendar: calendar([early]), now, techsNow: undefined, preview: null };

  const view = dayView(seen, { opener: () => undefined, onOpen: vi.fn() }, null as never);

  const lines = view.flatMap((column) => column.blocks.map((block) => block.line));
  expect(lines).toEqual(["Originally Dec 14 · 1 Main St"]);
});

it("Given such a job in the week, then its card says that day after the time", () => {
  const early = job({ status: "done", plannedStart: "2026-12-14T16:00:00.000Z" });
  const now = new Date("2026-12-11T20:00:00.000Z");
  const seen = { calendar: calendar([early]), now, techsNow: undefined, preview: null };

  const rows = weekView(seen, { opener: () => undefined, onOpen: vi.fn() });

  const times = rows.flatMap((row) => row.days.flat().map((card) => card.time));
  expect(times).toEqual([expect.stringMatching(/M · Originally Dec 14$/)]);
});

const query = (parts: Partial<Parameters<typeof calendarState>[0]> = {}) => ({
  isPending: false,
  hasData: true,
  isEmpty: false,
  errorCode: null,
  online: true,
  ...parts,
});

/** Not the shown day, so now adds no hours. */
const NEXT_DAY = new Date("2026-12-12T18:00:00.000Z");

describe("calendar columns and hours", () => {
  it("Given a calendar with techs Carlos and Dani and no jobs, when the page shows, then the columns read Needs a tech, Carlos, Dani in that order", () => {
    expect(dayColumns(calendar()).map((column) => column.name)).toEqual([
      "Needs a tech",
      "Carlos",
      "Dani",
    ]);
  });

  // Spec: agent-os/specs/2026-12-22-2001-web-today-v4 (a removed tech has an empty name).
  it('Given a removed tech, when the columns show, then theirs says "Removed person"', () => {
    const shown = { ...calendar([job()]), techs: [{ id: DANI, name: "" }] };

    expect(dayColumns(shown).map((column) => column.name)).toEqual([
      "Needs a tech",
      "Removed person",
    ]);
  });

  it("Given a job not taken yet (new or offered), when the page shows, then it is in the Needs a tech column", () => {
    const open = job({ status: "offered", techId: null });

    const columns = dayColumns(
      calendar([open, job({ id: "0193b6a0-7c00-7000-8000-0000000000c2" })]),
    );

    expect(columns[0]?.jobs).toEqual([open]);
    expect(columns[2]?.jobs).toHaveLength(1);
  });

  it("Given no job before 8 AM or after 8 PM, when the grid shows, then the hours run 8 AM to 8 PM; given a job 6:30 to 7:30 AM, then the hours start at 6 AM", () => {
    const early = job({ start: "2026-12-11T12:30:00.000Z" }); // 6:30 in Chicago

    expect(gridHours(calendar([job()]), NEXT_DAY)).toEqual({ from: 8, to: 20 });
    expect(gridHours(calendar([early]), NEXT_DAY).from).toBe(6);
  });

  // Spec: agent-os/specs/2026-12-27-0140-web-getting-around (Calendar).
  it("Given today at 9:10 PM, then the hours run to 11 PM, so now is on the grid; at 5:10 AM they start at 5 AM; at 11:30 PM they end at midnight", () => {
    const at = (time: string) => gridHours(calendar([]), new Date(time));

    expect(at("2026-12-12T03:10:00.000Z")).toEqual({ from: 8, to: 23 });
    expect(at("2026-12-11T11:10:00.000Z")).toEqual({ from: 5, to: 20 });
    expect(at("2026-12-12T05:30:00.000Z")).toEqual({ from: 8, to: 24 });
    expect(at("2026-12-11T20:00:00.000Z")).toEqual({ from: 8, to: 20 });
  });
});

describe("calendar day and now", () => {
  it('Given a calendar for 2026-12-10, when the toolbar shows, then it reads "Thursday, December 10" whatever the browser\'s time zone', () => {
    expect(dayTitle("2026-12-10")).toBe("Thursday, December 10");
  });

  it("Given the business day is 2026-12-15 in America/Chicago and the browser's day is 2026-12-16, when the owner presses Today, then 2026-12-15 is asked", () => {
    const at = new Date("2026-12-16T03:00:00Z");

    expect(businessToday(at, CHICAGO)).toBe("2026-12-15");
  });
});

describe("calendar live", () => {
  it("Given the calendar is on screen and the tab visible, when 15 s pass, then it is asked again", () => {
    expect(CALENDAR_REFRESH_MS).toBe(15_000);
    expect(refreshEvery({ visible: true, errorCode: null })).toBe(15_000);
  });

  it("Given the tab is hidden, the owner left the page, or the last answer was 403 or 404, when time passes, then it is not asked again", () => {
    expect(refreshEvery({ visible: false, errorCode: null })).toBe(false);
    expect(refreshEvery({ visible: true, errorCode: "permission_denied" })).toBe(false);
    expect(refreshEvery({ visible: true, errorCode: "not_found" })).toBe(false);
  });
});

describe("calendar states", () => {
  it("Given the calendar is loading with nothing held, when the page shows, then the loading state shows", () => {
    expect(calendarState(query({ isPending: true, hasData: false }))).toBe("loading");
  });

  it("Given the calendar failed to load, when the page shows, then the error state shows", () => {
    expect(calendarState(query({ hasData: false, errorCode: "internal" }))).toBe("error");
  });

  it("Given a day was held, when the browser is offline or the API answers `service_unavailable`, then the offline banner shows above the held day", () => {
    expect(calendarState(query({ online: false }))).toBe("offline");
    expect(calendarState(query({ errorCode: "service_unavailable" }))).toBe("offline");
  });

  it('Given a day was held, when a reload fails with another code while online, then a "Couldn\'t refresh" banner shows above the held day', () => {
    expect(calendarState(query({ errorCode: "internal" }))).toBe("stale");
  });

  it("Given no job on the asked day, when the page shows, then the empty state shows", () => {
    expect(calendarState(query({ isEmpty: true }))).toBe("empty");
  });

  it("Given the calendar answers 403 or 404 after a day was held, when the page shows, then the held day no longer shows and the error state shows", () => {
    expect(calendarState(query({ errorCode: "permission_denied" }))).toBe("error");
    expect(calendarState(query({ errorCode: "not_found" }))).toBe("error");
  });
});

describe("calendar week", () => {
  it("Given a week across two months, when Week shows, then the title names both", () => {
    expect(weekTitle("2025-12-08")).toBe("December 8 to 14");
    expect(weekTitle("2025-12-29")).toBe("December 29 to January 4");
  });
});

// Spec: agent-os/specs/2026-12-27-1930-calendar-and-jobs
describe("the day asked for", () => {
  it("Given it is another day where the business is, then its day is asked once its zone is known, and a picked day wins", () => {
    const now = new Date("2026-12-23T03:00:00Z");

    expect(askedDay(null, CHICAGO, now)).toBe("2026-12-22");
    expect(askedDay(null, "Asia/Jerusalem", now)).toBe("2026-12-23");
    expect(askedDay("2026-12-30", CHICAGO, now)).toBe("2026-12-30");
  });

  it("Given a phone's window, then the title is short", () => {
    expect(toolbarTitle("day", "2026-12-27", true)).toBe("Sun, Dec 27");
    expect(toolbarTitle("week", "2026-12-27", true)).toBe("Dec 27 to Jan 2");
  });
});
