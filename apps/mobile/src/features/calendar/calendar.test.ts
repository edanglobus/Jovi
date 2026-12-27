// Specs: agent-os/specs/2026-12-14-2030-calendar and 2026-12-24-0040-phone-calendar-v4 (B506): the business and
// the picks of the page, the arrows, the refresh and the key.
//
// Assumed door (`./calendar`) for B506. CalendarPicks is { businessId, day, techId }, all null at the start:
//   startPicks(); pickBusiness(picks, id); pickTech(picks, chipId); pickDay(picks, day)   the next picks
//   moveWeek(picks, shownDay, step)          the arrows: -1 or 1
//   canOpenCalendar(businesses)              the button on Jobs
//   shownBusiness(businesses, picks)         its id, or null: no access
//   businessChips(businesses, picks, names)  { id, label, on }[] for FilterChips; none with one business
//   shownDay(picks, now, timeZone)           the picked day, or the business's today
import type { Calendar, CalendarJob } from "@jovi/shared";
import { describe, expect, it } from "vitest";
import {
  backToToday,
  businessChips,
  CALENDAR_REFRESH_MS,
  calendarKey,
  calendarQueryKey,
  calendarRequest,
  canOpenCalendar,
  firstDay,
  moveWeek,
  nowLine,
  pickBusiness,
  pickDay,
  pickTech,
  refreshEvery,
  shiftDay,
  shownBusiness,
  shownDay,
  startPicks,
  weekDays,
} from "./calendar";
import { A, B, DANI, job, NOW, NY, OWNER, roles, TECH, TODAY, week } from "./fake-week";

const calendar = (parts: Partial<Calendar> = {}): Calendar =>
  week([], { from: "2026-12-14", days: 1, ...parts });
const short = (jobs: CalendarJob[]) => jobs.map((j) => j.id.slice(-2));

const both = roles({ [B]: OWNER, [A]: OWNER });
const names = [
  { id: B, name: "Bob Locks" },
  { id: A, name: "Key Pro" },
];

describe("way in", () => {
  it("Given a tech without `job.view_all`, then Jobs has no calendar button", () => {
    expect(canOpenCalendar(roles({ [A]: TECH }))).toBe(false);
    expect(shownBusiness(roles({ [A]: TECH }), startPicks())).toBeNull();
    expect(canOpenCalendar(roles({ [A]: TECH, [B]: ["job.view_all"] }))).toBe(true);
  });

  it("Given Jobs, when the calendar button is pressed, then the business's today opens, not the phone's or UTC's", () => {
    // 11:45 PM on the 22nd in New York.
    const late = new Date("2026-12-23T04:45:00.000Z");

    expect(shownDay(startPicks(), late, NY)).toBe(TODAY);
    expect(shownDay(startPicks(), late, "Asia/Jerusalem")).toBe("2026-12-23");
  });
});

describe("more than one business", () => {
  it("Given `job.view_all` in two or more businesses, then a row of business chips is above the week strip, the first one picked", () => {
    const chips = businessChips(both, startPicks(), names);

    expect(shownBusiness(both, startPicks())).toBe(A);
    expect(chips).toEqual([
      { id: A, label: "Key Pro", on: true },
      { id: B, label: "Bob Locks", on: false },
    ]);
  });

  it("Given names that are not read yet, then the chips say Business 1 and Business 2", () => {
    const chips = businessChips(both, startPicks(), undefined);

    expect(chips.map((chip) => chip.label)).toEqual(["Business 1", "Business 2"]);
  });

  it("Given one business, then there is no row of business chips", () => {
    const oneOwned = roles({ [A]: OWNER, [B]: TECH });

    expect(businessChips(roles({ [A]: OWNER }), startPicks(), names)).toEqual([]);
    expect(businessChips(oneOwned, startPicks(), names)).toEqual([]);
  });

  it("Given another business is picked, then that business's week is read and the tech filter is Everyone again", () => {
    const danis = { businessId: null, day: "2026-12-24", from: TODAY, techId: DANI };

    const picks = pickBusiness(danis, B);

    expect(picks).toEqual({ businessId: B, day: "2026-12-24", from: TODAY, techId: null });
    expect(shownBusiness(both, picks)).toBe(B);
    expect(businessChips(both, picks, names).map((chip) => chip.on)).toEqual([false, true]);
  });

  it("Given a picked business whose `job.view_all` was taken away, then the first one shows again", () => {
    const picks = pickBusiness(startPicks(), B);

    expect(shownBusiness(roles({ [A]: OWNER, [B]: TECH }), picks)).toBe(A);
  });

  it("Given `job.view_all` in business B only, then the calendar asks for B and never for A", () => {
    const onlyB = roles({ [A]: TECH, [B]: ["job.view_all"] });

    expect(shownBusiness(onlyB, startPicks())).toBe(B);
    expect(shownBusiness(onlyB, pickBusiness(startPicks(), A))).toBe(B);
  });
});

describe("what is picked", () => {
  it("Given the arrows, when pressed, then the same weekday seven days back or ahead shows, and the seven days move with it", () => {
    const shown = { day: "2026-12-24", from: TODAY };
    const ahead = moveWeek(startPicks(), shown, 1);
    const back = moveWeek(startPicks(), shown, -1);

    expect([back, ahead].map((picks) => shownDay(picks, NOW, NY))).toEqual([
      "2026-12-17",
      "2026-12-31",
    ]);
    expect([back, ahead].map((picks) => firstDay(picks, NOW, NY))).toEqual([
      "2026-12-15",
      "2026-12-29",
    ]);
  });

  it("Given nothing picked, then today is shown and is the first of the seven days; Today comes back to it", () => {
    const away = pickTech(moveWeek(startPicks(), { day: TODAY, from: TODAY }, 1), DANI);

    expect([shownDay, firstDay].map((of) => of(startPicks(), NOW, NY))).toEqual([TODAY, TODAY]);
    expect(backToToday(away)).toEqual({ ...startPicks(), techId: DANI });
  });

  it("Given a picked tech, when another day or week shows, then they stay picked", () => {
    const danis = pickTech(startPicks(), DANI);

    expect(pickDay(danis, "2026-12-24", TODAY)).toEqual({
      ...danis,
      day: "2026-12-24",
      from: TODAY,
    });
    expect(moveWeek(danis, { day: TODAY, from: TODAY }, 1).techId).toBe(DANI);
  });

  it("Given a tech is picked, when Everyone is pressed, then no tech is picked", () => {
    const danis = pickTech(startPicks(), DANI);

    expect(danis.techId).toBe(DANI);
    expect(pickTech(danis, "everyone").techId).toBeNull();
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
  it("given the Week view, when it shows, then the seven days from the asked one show and tapping a day opens its Day view", () => {
    expect(calendarRequest("week", "2026-12-17")).toEqual({ from: "2026-12-17", days: 7 });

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

  it("given access is gone (403, 404 or `no_business`), when time passes, then the calendar stops asking", () => {
    expect(refreshEvery({ appActive: true, focused: true, errorCode: "permission_denied" })).toBe(
      false,
    );
    expect(refreshEvery({ appActive: true, focused: true, errorCode: "not_found" })).toBe(false);
    expect(refreshEvery({ appActive: true, focused: true, errorCode: "no_business" })).toBe(false);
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
