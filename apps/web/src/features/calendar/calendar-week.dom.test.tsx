// Spec: agent-os/specs/2026-12-23-1500-web-calendar-v4 (Week, Header and toolbar). The whole page with
// its hooks; the API and the signed in person are fakes (test/calendar-page.fake.tsx).
// Now is 2:10 PM, Tuesday Dec 22 2026, Chicago; Week is seven days from today, Dec 22 to 28.
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import {
  block,
  canceled,
  headOf,
  isOff,
  jobOf,
  lastCalendarAsk,
  noTech,
  openCalendar,
  setUpCalendar,
  showWeek,
  weekRow,
  weekRows,
} from "../../../test/calendar-page.fake";
import {
  badgeIn,
  button,
  host,
  pickedView,
  press,
  tearDown,
  view,
  words,
} from "../../../test/jobs-page.fake";
import { CalendarPage } from ".";

vi.mock("../../api", async () => (await import("../../../test/jobs-page.fake")).fakeApi);
vi.mock("../auth", async () => (await import("../../../test/jobs-page.fake")).fakeAuth);

let day: ReturnType<typeof setUpCalendar>;
beforeEach(() => {
  day = setUpCalendar();
});
afterEach(tearDown);

const WEEK = ["22", "23", "24", "25", "26", "27", "28"].map((date) => `2026-12-${date}`);
const cell = (name: string, date: string) => weekRow(name)?.querySelector(`[data-day="${date}"]`);
const dayHead = (name: RegExp) =>
  [...host.querySelectorAll("button")].find((one) => name.test(words(one)));

describe("calendar week", () => {
  it("Given Week, when it shows, then each tech is a row with their number of jobs, Needs a tech on top, and the days are seven from today", async () => {
    await openCalendar(<CalendarPage />, [...Object.values(day), canceled()]);

    await showWeek();

    expect(lastCalendarAsk()).toMatchObject({ from: "2026-12-22", days: 7 });
    expect(weekRows()).toEqual(["Needs a tech", "Dani Reyes", "Mike Tan", "Carlos Mendez"]);
    expect(headOf("Needs a tech")).toMatch(/1 job$/);
    expect(headOf("Mike Tan")).toMatch(/1 job$/);
    expect(
      [...(weekRow("Dani Reyes")?.querySelectorAll("[data-day]") ?? [])].map((one) =>
        one.getAttribute("data-day"),
      ),
    ).toEqual(WEEK);
    expect(words(host)).toMatch(/Today ?22.*Wed ?23.*Thu ?24.*Fri ?25.*Sat ?26.*Sun ?27.*Mon ?28/);
    expect(cell("Mike Tan", "2026-12-22")?.textContent).toContain("James Carter");
    expect(cell("Dani Reyes", "2026-12-22")?.textContent).toMatch(/Sarah Miller.*Omar Haddad/);
  });

  it("Given a job at 11:30 PM business time, when Week shows, then it is under that day and not the UTC one", async () => {
    const night = jobOf({ start: "2026-12-24T05:30:00.000Z" });
    await openCalendar(<CalendarPage />, [night]);

    await showWeek();

    expect(cell("Dani Reyes", "2026-12-23")?.contains(block(night))).toBe(true);
    expect(words(block(night))).toContain("11:30 PM");
  });

  it('Given a late job, when Week shows, then its card has the time and "late"', async () => {
    await openCalendar(<CalendarPage />);

    await showWeek();

    expect(words(block(day.linda))).toContain("1:30 PM, late");
    expect(badgeIn(block(day.linda))).toMatchObject({ tone: "info", hollow: true });
    expect(words(block(day.omar))).toContain("5:15 PM");
    expect(words(block(day.omar))).not.toMatch(/late/);
  });

  it("Given Week, when it shows, then under it the six status words say what each dot means", async () => {
    await openCalendar(<CalendarPage />, [day.omar]);

    await showWeek();

    expect(words(host)).toMatch(/Needs a tech ?Accepted ?On the way ?Arrived ?Done ?Canceled$/);
  });

  it("Given a day head, when it is pressed, then that day opens in Day", async () => {
    await openCalendar(<CalendarPage />);
    await showWeek();

    await press(dayHead(/^Wed ?23$/));

    expect(lastCalendarAsk()).toMatchObject({ from: "2026-12-23", days: 1 });
    expect(pickedView()).toEqual(["Day"]);
    expect(words(host)).toContain("Wednesday, December 23");
  });
});

describe("calendar header and toolbar", () => {
  it("Given today, when Day shows, then the line under the title counts the jobs, those that need a tech and those that are late", async () => {
    await openCalendar(<CalendarPage />);
    const design = words(host.querySelector("header"));

    await openCalendar(<CalendarPage />, [day.omar]);

    expect(design).toContain("5 jobs today. 1 needs a tech, 1 is late.");
    expect(words(host.querySelector("header"))).toMatch(/1 job today\.$/);
  });

  it('Given another day or a week, when it shows, then the line has no "today" and Week says "in the next 7 days" only from today', async () => {
    const tomorrow = noTech({ start: "2026-12-23T17:30:00.000Z" });
    const nextWeek = jobOf({ start: "2026-12-29T17:30:00.000Z" });
    await openCalendar(<CalendarPage />, [...Object.values(day), tomorrow, nextWeek]);
    const line = () => words(host.querySelector("header"));

    await press(button("Next day"));
    const other = line();
    await press(button("Today"));
    await showWeek();
    const thisWeek = line();
    await press(button("Next 7 days"));

    expect(other).toMatch(/1 job\. 1 needs a tech\.$/);
    expect(thisWeek).toMatch(/6 jobs in the next 7 days\. 2 need a tech\.$/);
    expect(line()).toMatch(/1 job\.$/);
  });

  it("Given Day or Week, when an arrow is pressed, then the day or the seven days before or after are asked", async () => {
    await openCalendar(<CalendarPage />);

    await press(button("Previous day"));
    const before = lastCalendarAsk();
    await press(button("Next day"));
    await press(button("Next day"));
    const after = lastCalendarAsk();
    await showWeek();
    await press(button("Next 7 days"));
    const nextWeek = lastCalendarAsk();
    await press(button("Previous 7 days"));
    await press(button("Previous 7 days"));

    expect(before).toMatchObject({ from: "2026-12-21", days: 1 });
    expect(after).toMatchObject({ from: "2026-12-23", days: 1 });
    expect(nextWeek).toMatchObject({ from: "2026-12-30", days: 7 });
    expect(lastCalendarAsk()).toMatchObject({ from: "2026-12-16", days: 7 });
    expect(view("Week")?.getAttribute("aria-checked")).toBe("true");
  });

  it("Given another day or week, when Today is pressed, then the business's today is asked; already there, the button is off", async () => {
    // 3 AM UTC on Dec 23 is still Dec 22 in Chicago.
    vi.setSystemTime(new Date("2026-12-23T03:00:00Z"));
    await openCalendar(<CalendarPage />);
    await press(button("Next day"));
    await press(button("Next day"));
    const away = isOff(button("Today"));

    await press(button("Today"));
    const today = lastCalendarAsk();
    const there = isOff(button("Today"));
    await showWeek();
    const thisWeek = isOff(button("Today"));
    await press(button("Next 7 days"));
    await press(button("Today"));

    expect(away).toBe(false);
    expect(today).toMatchObject({ from: "2026-12-22", days: 1 });
    expect(there).toBe(true);
    expect(thisWeek).toBe(true);
    expect(lastCalendarAsk()).toMatchObject({ from: "2026-12-22", days: 7 });
  });

  it("Given a week across two months, when Week shows, then the title names both", async () => {
    await openCalendar(<CalendarPage />);
    const shownDay = words(host);
    await showWeek();
    const one = words(host);

    await press(button("Next 7 days"));

    expect(shownDay).toContain("Tuesday, December 22");
    expect(one).toContain("December 22 to 28");
    expect(words(host)).toContain("December 29 to January 4");
  });
});
