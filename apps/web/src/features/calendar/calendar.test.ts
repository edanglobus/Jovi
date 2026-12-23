// Spec: agent-os/specs/2026-12-14-2350-web-calendar (Day grid, Day and now, Live, States,
// Permissions) and agent-os/specs/2026-12-15-0010-web-week-view (Week), and
// agent-os/specs/2026-12-18-2200-calendar-block-price (Day block line). Page logic in plain .ts,
// tested in node.
import type { Calendar, CalendarJob } from "@jovi/shared";
import { describe, expect, it } from "vitest";
import {
  businessToday,
  byTech,
  CALENDAR_REFRESH_MS,
  calendarState,
  dayBlockLine,
  dayColumns,
  dayTitle,
  gridHours,
  keptTech,
  refreshEvery,
  statusLook,
  weekBlockLine,
  weekHeads,
  weekHours,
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

const query = (parts: Partial<Parameters<typeof calendarState>[0]> = {}) => ({
  isPending: false,
  hasData: true,
  isEmpty: false,
  errorCode: null,
  online: true,
  ...parts,
});

describe("calendar columns and hours", () => {
  it("Given a calendar with techs Carlos and Dani and no jobs, when the page shows, then the columns read Unassigned, Carlos, Dani in that order", () => {
    expect(dayColumns(calendar()).map((column) => column.name)).toEqual([
      "Unassigned",
      "Carlos",
      "Dani",
    ]);
  });

  // Spec: agent-os/specs/2026-12-22-2001-web-today-v4 (a removed tech has an empty name).
  it('Given a removed tech, when the columns and a week block show, then both say "Removed person"', () => {
    const theirs = job();
    const shown = { ...calendar([theirs]), techs: [{ id: DANI, name: "" }] };

    expect(dayColumns(shown).map((column) => column.name)).toEqual([
      "Unassigned",
      "Removed person",
    ]);
    expect(weekBlockLine(shown, theirs)).toBe("Removed person · 10:00");
  });

  it("Given a job not taken yet (new or offered), when the page shows, then it is in the Unassigned column with the Offered look", () => {
    const open = job({ status: "offered", techId: null });

    const columns = dayColumns(
      calendar([open, job({ id: "0193b6a0-7c00-7000-8000-0000000000c2" })]),
    );

    expect(columns[0]?.jobs).toEqual([open]);
    expect(columns[2]?.jobs).toHaveLength(1);
    expect(statusLook("new")).toBe("offered");
    expect(statusLook("offered")).toBe("offered");
  });

  it("Given jobs accepted, on the way, arrived and done, when their blocks show, then they have the Scheduled, On the way, In progress and Closed looks", () => {
    expect(
      (["accepted", "on_the_way", "arrived", "done"] as const).map((status) => statusLook(status)),
    ).toEqual(["scheduled", "on_the_way", "in_progress", "closed"]);
  });

  it("Given no job before 8 AM or after 8 PM, when the grid shows, then the hours run 8 AM to 8 PM; given a job 6:30 to 7:30 AM, then the hours start at 6 AM", () => {
    const early = job({ start: "2026-12-11T12:30:00.000Z" }); // 6:30 in Chicago

    expect(gridHours(calendar([job()]))).toEqual({ from: 8, to: 20 });
    expect(gridHours(calendar([early])).from).toBe(6);
  });
});

describe("calendar day and now", () => {
  it('Given a calendar for 2026-12-10, when the toolbar shows, then it reads "Thursday, Dec 10" whatever the browser\'s time zone', () => {
    expect(dayTitle("2026-12-10")).toBe("Thursday, Dec 10");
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

// The spec's week dates come from the design's 2025 frames (Monday Dec 8, Thursday Dec 11);
// in 2026 those days fall on other weekdays, so the week tests pin them in 2025.
const MIKE = "0193b6a0-7c00-7000-8000-0000000000a3";

const week = (jobs: CalendarJob[] = [], from = "2025-12-08"): Calendar => ({
  timeZone: CHICAGO,
  from,
  days: 7,
  techs: [
    { id: DANI, name: "Dani" },
    { id: MIKE, name: "Mike" },
  ],
  jobs,
});

describe("calendar week", () => {
  it('Given a week calendar from 2025-12-08, when the toolbar shows, then it reads "Dec 8 – 14"; given 2025-12-29, then "Dec 29 – Jan 4"', () => {
    expect(weekTitle("2025-12-08")).toBe("Dec 8 – 14");
    expect(weekTitle("2025-12-29")).toBe("Dec 29 – Jan 4");
  });

  it("Given a week calendar from 2025-12-08, when the grid shows, then seven day heads read MON 8 to SUN 14 in that order", () => {
    const heads = weekHeads("2025-12-08", "2025-12-20");

    expect(heads.map((head) => `${head.weekday} ${head.date}`)).toEqual([
      "MON 8",
      "TUE 9",
      "WED 10",
      "THU 11",
      "FRI 12",
      "SAT 13",
      "SUN 14",
    ]);
    expect(heads.map((head) => head.day)).toEqual([
      "2025-12-08",
      "2025-12-09",
      "2025-12-10",
      "2025-12-11",
      "2025-12-12",
      "2025-12-13",
      "2025-12-14",
    ]);
  });

  it("Given business today is 2025-12-11, when the week of 2025-12-08 shows, then the THU 11 head is marked today and no other", () => {
    const heads = weekHeads("2025-12-08", "2025-12-11");

    expect(heads.filter((head) => head.today).map((head) => head.day)).toEqual(["2025-12-11"]);
  });

  it('Given a job accepted by Mike starting 2025-12-08 09:30 business time for 60 minutes, when the grid shows, then its block reads "Mike · 9:30"', () => {
    const mikes = job({ techId: MIKE, start: "2025-12-08T15:30:00.000Z" }); // 9:30 in Chicago

    expect(weekBlockLine(week([mikes]), mikes)).toBe("Mike · 9:30");
  });

  it('Given a job not taken yet at 15:00, when its block shows, then it reads "Unassigned · 3:00"', () => {
    const open = job({ status: "offered", techId: null, start: "2025-12-09T21:00:00.000Z" });

    expect(weekBlockLine(week([open]), open)).toBe("Unassigned · 3:00");
  });

  it("Given no job of the week before 8 AM or after 8 PM, when the grid shows, then the hours run 8 AM to 8 PM; given one job on Wednesday 6:30 to 7:30 AM, then they start at 6 AM", () => {
    const monday = job({ start: "2025-12-08T16:00:00.000Z" }); // Mon 10:00
    const wednesdayEarly = job({ start: "2025-12-10T12:30:00.000Z" }); // Wed 6:30

    expect(weekHours(week([monday]))).toEqual({ from: 8, to: 20 });
    expect(weekHours(week([monday, wednesdayEarly])).from).toBe(6);
  });

  it("Given a week with jobs of Mike, Dani and one not taken, when the filter is All techs, then all three show; given Dani is picked, then only Dani's jobs show", () => {
    const danis = job({ id: "0193b6a0-7c00-7000-8000-0000000000d1", techId: DANI });
    const mikes = job({ id: "0193b6a0-7c00-7000-8000-0000000000d2", techId: MIKE });
    const open = job({ id: "0193b6a0-7c00-7000-8000-0000000000d3", techId: null });
    const all = week([danis, mikes, open]);

    expect(byTech(all, null).jobs).toEqual([danis, mikes, open]);
    expect(byTech(all, DANI).jobs).toEqual([danis]);
  });

  it("Given Mike is picked, when the owner moves to a week whose techs do not list Mike, then the filter goes back to All techs", () => {
    const withoutMike: Calendar = { ...week(), techs: [{ id: DANI, name: "Dani" }] };

    expect(keptTech(withoutMike, MIKE)).toBeNull();
    expect(keptTech(week(), MIKE)).toBe(MIKE);
    expect(keptTech(undefined, MIKE)).toBe(MIKE);
  });

  it("Given the week calendar answers 403 or 404 after a week was held, when the page shows, then the error state shows and it is not asked again", () => {
    // A week was held (hasData), so only lost access turns it into the error state.
    expect(calendarState(query({ errorCode: "permission_denied" }))).toBe("error");
    expect(calendarState(query({ errorCode: "not_found" }))).toBe("error");
    expect(refreshEvery({ visible: true, errorCode: "permission_denied" })).toBe(false);
  });
});

describe("calendar day block line", () => {
  it('Given an `accepted` Day block at "Sunset Park" quoted 12000, when the Day grid shows, then its second line reads "Sunset Park · $120"', () => {
    const taken = job({ status: "accepted", address: "Sunset Park", quotedPriceCents: 12000 });

    const line = dayBlockLine(taken);

    expect(line).toBe("Sunset Park · $120");
  });

  it('Given a block quoted 12550, when it shows, then the line reads "Sunset Park · $125.50"', () => {
    const taken = job({ address: "Sunset Park", quotedPriceCents: 12550 });

    const line = dayBlockLine(taken);

    expect(line).toBe("Sunset Park · $125.50");
  });

  it('Given an `offered` block at "Bay Ridge" with offeredTo 2 and quoted 9500, when it shows, then the line reads "Bay Ridge · offered to 2" (no price)', () => {
    const open = job({
      status: "offered",
      techId: null,
      address: "Bay Ridge",
      quotedPriceCents: 9500,
      offeredTo: 2,
    });

    const line = dayBlockLine(open);

    expect(line).toBe("Bay Ridge · offered to 2");
  });

  it('Given an `offered` block with offeredTo 0 and quoted 9500, when it shows, then the line reads "Bay Ridge · $95"', () => {
    const open = job({
      status: "offered",
      techId: null,
      address: "Bay Ridge",
      quotedPriceCents: 9500,
      offeredTo: 0,
    });

    const line = dayBlockLine(open);

    expect(line).toBe("Bay Ridge · $95");
  });

  it("Given a block with no quoted price and offeredTo 0, when it shows, then the line reads the address alone, as before", () => {
    const plain = job({ address: "1 Main St", quotedPriceCents: null, offeredTo: 0 });

    const line = dayBlockLine(plain);

    expect(line).toBe("1 Main St");
  });
});

// Spec: agent-os/specs/2026-12-23-1432-job-text-and-address-rules
describe("Day block line with no address (B531)", () => {
  it('Given a job with no address, when the web Day block draws, then the second line is the price or "offered to 2" alone, or empty, with no "·"', () => {
    const priced = job({ address: "", quotedPriceCents: 12000 });
    const offered = job({ address: "", status: "offered", techId: null, offeredTo: 2 });
    const plain = job({ address: "" });

    const lines = [priced, offered, plain].map(dayBlockLine);

    expect(lines).toEqual(["$120", "offered to 2", ""]);
  });
});
