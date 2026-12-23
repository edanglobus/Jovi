// Spec: agent-os/specs/2026-12-14-2030-calendar
// The app has no component test runner, so these test the feature logic the calendar screen calls.
import { type Calendar, type CalendarJob, statusWord } from "@jovi/shared";
import { describe, expect, it, vi } from "vitest";
import { t } from "../../i18n";
import {
  CALENDAR_REFRESH_MS,
  calendarKey,
  calendarQueryKey,
  calendarRequest,
  calendarState,
  dayColumns,
  isEmptyCalendar,
  lanes,
  nowLine,
  placeBlock,
  refreshEvery,
  shiftDay,
  todayViews,
  weekDays,
} from "./calendar";
import { legend, looks } from "./components/looks";

// Only its colors are used here; the real door needs a phone.
vi.mock("@jovi/ui", async () => ({ colors: (await import("@jovi/shared")).colors }));

const NY = "America/New_York";
const ANN = "0193b6a0-7c00-7000-8000-0000000000a1";
const MIKE = "0193b6a0-7c00-7000-8000-0000000000a2";

const job = (id: string, parts: Partial<CalendarJob> = {}): CalendarJob => ({
  id: `0193b6a0-7c00-7000-8000-0000000000${id}`,
  status: "accepted",
  urgent: false,
  techId: MIKE,
  jobType: { name: "Car lockout", icon: "car" },
  address: "1 Main St",
  start: "2026-12-14T15:00:00.000Z",
  minutes: 30,
  quotedPriceCents: null,
  offeredTo: 0,
  customerName: null,
  lateSince: null,
  techPhone: null,
  ...parts,
});

const calendar = (parts: Partial<Calendar> = {}): Calendar => ({
  timeZone: NY,
  from: "2026-12-14",
  days: 1,
  techs: [
    { id: ANN, name: "Ann" },
    { id: MIKE, name: "Mike" },
  ],
  jobs: [],
  ...parts,
});

const short = (jobs: CalendarJob[]) => jobs.map((j) => j.id.slice(-2));

describe("todayViews", () => {
  it("given a person with `job.view_all`, when Today shows, then a List / Calendar switch shows; List is the board, Calendar the calendar", () => {
    expect(todayViews(["job.view_all", "job.create"])).toEqual(["list", "calendar"]);
  });

  it("given a tech without `job.view_all`, when Today shows, then there is no switch", () => {
    expect(todayViews(["job.accept", "job.update_status"])).toEqual([]);
  });
});

describe("dayColumns", () => {
  it("given the Day view, when jobs load, then columns are Needs a tech then each tech", () => {
    const columns = dayColumns(
      calendar({
        jobs: [
          job("c1", { techId: MIKE }),
          job("c2", { techId: null, status: "offered" }),
          job("c3", { techId: ANN }),
        ],
      }),
    );

    expect(columns.map((c) => c.techId)).toEqual([null, ANN, MIKE]);
    expect(columns.map((c) => short(c.jobs))).toEqual([["c2"], ["c3"], ["c1"]]);
    expect(columns.map((c) => c.name)).toEqual(["Needs a tech", "Ann", "Mike"]);
  });

  it('given no jobs in the view, when the calendar shows, then "No jobs in this view" shows with the tech columns still drawn', () => {
    const empty = calendar();

    expect(isEmptyCalendar(empty)).toBe(true);
    expect(dayColumns(empty).map((c) => c.techId)).toEqual([null, ANN, MIKE]);
    expect(isEmptyCalendar(calendar({ jobs: [job("c1")] }))).toBe(false);
  });
});

describe("placeBlock", () => {
  it("given the Day view, when jobs load, then blocks are placed by business-time start and length", () => {
    // 15:00 UTC is 10:00 in New York.
    expect(placeBlock(job("c1"), "2026-12-14", NY)).toEqual({ startMinute: 600, minutes: 30 });
  });

  it("given a job at 23:30 business time, when its day is drawn, then it sits at 23:30 of that day even though UTC says the next day", () => {
    const late = job("c1", { start: "2026-12-15T04:30:00.000Z", minutes: 60 });

    expect(placeBlock(late, "2026-12-14", NY)).toEqual({ startMinute: 1410, minutes: 60 });
  });
});

describe("lanes", () => {
  it("given two jobs of one day that overlap, when the week draws, then they sit side by side; a later one gets the full width", () => {
    const found = lanes(
      [
        job("c1", { start: "2026-12-14T15:00:00.000Z", minutes: 60 }),
        job("c2", { start: "2026-12-14T15:30:00.000Z", minutes: 30 }),
        job("c3", { start: "2026-12-14T17:00:00.000Z", minutes: 30 }),
      ],
      "2026-12-14",
      NY,
    );

    expect([...found.entries()].map(([id, place]) => [id.slice(-2), place])).toEqual([
      ["c1", { lane: 0, of: 2 }],
      ["c2", { lane: 1, of: 2 }],
      ["c3", { lane: 0, of: 1 }],
    ]);
  });
});

// Spec: agent-os/specs/2026-12-23-1331-one-status-word (B481). A block and the legend take their
// look by the job's status word (`looks` and `legend` of components/looks.ts).
describe("the calendar's looks", () => {
  it("Given the calendar, when it shows, then the column with no tech says Needs a tech and the legend has the shared words", () => {
    const [noTech] = dayColumns(calendar());

    const words = legend.map((word) => t(`status.${word}`));

    expect(noTech?.name).toBe("Needs a tech");
    expect(words).toEqual(["Needs a tech", "Accepted", "On the way", "Arrived", "Done"]);
  });

  it("given the Day view, when jobs load, then each status has the look of its own word", () => {
    const statuses = ["new", "offered", "accepted", "on_the_way", "arrived", "done"] as const;

    const found = statuses.map((status) => looks[statusWord(status)]);

    expect(found.every((look) => look !== undefined)).toBe(true);
    expect(found[0]).toBe(found[1]);
    expect(new Set(found).size).toBe(5);
  });
});

describe("nowLine", () => {
  it("given today is shown, when the screen draws, then a red line marks now in the business time zone; on another day there is none", () => {
    // 2026-12-15 03:15 UTC is 22:15 on the 14th in New York.
    const now = new Date("2026-12-15T03:15:00.000Z");

    expect(nowLine(now, "2026-12-14", NY)).toBe(22 * 60 + 15);
    expect(nowLine(now, "2026-12-15", NY)).toBeNull();
    expect(nowLine(now, "2026-12-13", NY)).toBeNull();
  });
});

describe("shiftDay", () => {
  it("given the arrows, when the owner taps them, then the day (or week) moves back or ahead by one", () => {
    expect(shiftDay("2026-12-14", "day", 1)).toBe("2026-12-15");
    expect(shiftDay("2026-12-14", "day", -1)).toBe("2026-12-13");
    expect(shiftDay("2026-12-31", "day", 1)).toBe("2027-01-01");
    expect(shiftDay("2026-12-14", "week", 1)).toBe("2026-12-21");
    expect(shiftDay("2026-12-14", "week", -1)).toBe("2026-12-07");
  });
});

describe("weekDays and calendarRequest", () => {
  it("given the Week view, when it shows, then Monday to Sunday of the week show and tapping a day opens its Day view", () => {
    // 2026-12-17 is a Thursday; its week runs Monday 14 to Sunday 20.
    expect(calendarRequest("week", "2026-12-17")).toEqual({ from: "2026-12-14", days: 7 });

    const week = weekDays(
      calendar({
        days: 7,
        jobs: [
          job("c1", { start: "2026-12-14T15:00:00.000Z" }),
          // 23:30 Sunday in New York is Monday in UTC: it stays on Sunday.
          job("c2", { start: "2026-12-21T04:30:00.000Z" }),
        ],
      }),
    );

    expect(week.map((d) => d.day)).toEqual([
      "2026-12-14",
      "2026-12-15",
      "2026-12-16",
      "2026-12-17",
      "2026-12-18",
      "2026-12-19",
      "2026-12-20",
    ]);
    expect(short(week[0]?.jobs ?? [])).toEqual(["c1"]);
    expect(short(week[6]?.jobs ?? [])).toEqual(["c2"]);
    expect(calendarRequest("day", "2026-12-17")).toEqual({ from: "2026-12-17", days: 1 });
  });
});

describe("refreshEvery", () => {
  it("given the calendar is on screen and the app in front, when 15 s pass, then it reads again; in the background or off screen it stops", () => {
    expect(CALENDAR_REFRESH_MS).toBe(15_000);
    expect(refreshEvery({ appActive: true, focused: true, errorCode: null })).toBe(15_000);
    expect(refreshEvery({ appActive: false, focused: true, errorCode: null })).toBe(false);
    expect(refreshEvery({ appActive: true, focused: false, errorCode: null })).toBe(false);
  });

  it("given access is gone (403 or 404), when time passes, then the calendar stops asking", () => {
    expect(refreshEvery({ appActive: true, focused: true, errorCode: "permission_denied" })).toBe(
      false,
    );
    expect(refreshEvery({ appActive: true, focused: true, errorCode: "not_found" })).toBe(false);
  });
});

describe("calendarState", () => {
  it("given the calendar is loading, failed, or the phone is offline, when it shows, then loading, retry or offline state shows", () => {
    expect(calendarState({ isPending: true, hasData: false, errorCode: null })).toBe("loading");
    expect(calendarState({ isPending: false, hasData: false, errorCode: "internal" })).toBe(
      "failed",
    );
    expect(
      calendarState({ isPending: false, hasData: false, errorCode: "service_unavailable" }),
    ).toBe("offline");
  });

  it("given a calendar read once, when a reload fails, then the last read stays unless access is gone (403 or 404)", () => {
    expect(calendarState({ isPending: false, hasData: true, errorCode: "internal" })).toBe("ready");
    expect(calendarState({ isPending: false, hasData: true, errorCode: "permission_denied" })).toBe(
      "failed",
    );
    expect(calendarState({ isPending: false, hasData: true, errorCode: "not_found" })).toBe(
      "failed",
    );
  });
});

// Spec: agent-os/specs/2026-12-18-2100-undo-toast-fixes (B250)
describe("calendar query key", () => {
  it("given the calendar of a business for any day or week, when its query key is built, then it starts with that business's calendar key", () => {
    const business = "0193b6a0-7c00-7000-8000-00000000000a";

    const day = calendarQueryKey(business, "2026-12-18", 1);
    const week = calendarQueryKey(business, "2026-12-14", 7);

    expect(day.slice(0, calendarKey(business).length)).toEqual(calendarKey(business));
    expect(week.slice(0, calendarKey(business).length)).toEqual(calendarKey(business));
    expect(day).not.toEqual(week);
    expect(calendarKey(business)).not.toEqual(calendarKey("0193b6a0-7c00-7000-8000-00000000000b"));
  });
});
