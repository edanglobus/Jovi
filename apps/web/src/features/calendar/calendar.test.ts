// Spec: agent-os/specs/2026-12-14-2350-web-calendar (Day grid, Day and now, Live, States,
// Permissions). Page logic in plain .ts, tested in node.
import type { Calendar, CalendarJob } from "@jovi/shared";
import { describe, expect, it } from "vitest";
import {
  businessToday,
  CALENDAR_REFRESH_MS,
  calendarState,
  dayColumns,
  dayTitle,
  gridHours,
  refreshEvery,
  statusLook,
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
