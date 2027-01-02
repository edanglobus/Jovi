// Spec: agent-os/specs/2026-12-28-1400-servlex-look (Calendar on the web, B932). The whole page with its hooks; the
// API and the signed in person are fakes (test/calendar-page.fake.tsx). Now is 2:10 PM, Tuesday Dec 22 2026, Chicago.
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import {
  block,
  calendarAnswer,
  calendarAsks,
  canceled,
  column,
  columns,
  find,
  headOf,
  jobOf,
  lastCalendarAsk,
  noTech,
  openCalendar,
  openJob,
  setUpCalendar,
  showWeek,
  weekRow,
  weekRows,
  world,
} from "../../../test/calendar-page.fake";
import {
  api,
  auth,
  button,
  CARLOS_PHONE,
  DANI,
  detailsOf,
  dialog,
  failed,
  host,
  named,
  ok,
  press,
  sentTo,
  setWindowWidth,
  shown,
  tearDown,
  wait,
  words,
} from "../../../test/jobs-page.fake";
import { NewJobOpener } from "../ui";
import { CalendarPage } from ".";

const look = vi.hoisted(() => ({ isNew: true }));
vi.mock("../../api", async () => (await import("../../../test/jobs-page.fake")).fakeApi);
vi.mock("../auth", async () => (await import("../../../test/jobs-page.fake")).fakeAuth);
vi.mock("../new-look", async (load) => ({
  ...(await load<object>()),
  useIsNewLook: () => look.isNew,
}));

let day: ReturnType<typeof setUpCalendar>;
beforeEach(() => {
  look.isNew = true;
  day = setUpCalendar();
});
afterEach(tearDown);

const REFRESH = 15_000;
const strip = () => [...host.querySelectorAll<HTMLElement>("[data-strip-day]")];
const stripWords = () => strip().map(words);
const stripDay = (date: string) => find(`[data-strip-day="2026-12-${date}"]`);
const pickedDay = () =>
  strip()
    .find((one) => one.getAttribute("aria-checked") === "true")
    ?.getAttribute("data-strip-day");
const fillOf = (one: Parameters<typeof block>[0]) =>
  block(one).querySelector("button")?.className ?? "";
const wednesday = () =>
  jobOf({ id: "11111111-0000-4000-8000-000000000001", start: "2026-12-23T16:00:00.000Z" });

describe("Calendar in the new look: the seven days", () => {
  it("Given Day opens, then seven days from today say how full they are", async () => {
    world.jobs.push(wednesday());
    await openCalendar(<CalendarPage />);

    expect(stripWords()).toEqual([
      "Today 22 1 needs a tech",
      "Wed 23 1 job",
      "Thu 24 Free",
      "Fri 25 Free",
      "Sat 26 Free",
      "Sun 27 Free",
      "Mon 28 Free",
    ]);
    expect(pickedDay()).toBe("2026-12-22");
    expect(shown()).toContain("December 22 to 28");
  });

  // The whole window on the web (B952).
  it("Given Calendar, then the days' arrows, Today and Day / Week are in the page's top", async () => {
    await openCalendar(<CalendarPage />);

    const top = document.querySelector("h1")?.closest("header")?.textContent;
    for (const part of ["December 22 to 28", "Today", "Day", "Week"]) expect(top).toContain(part);
  });

  it("Given a day is pressed, then it shows with no new read and the seven stay; Today goes back", async () => {
    const wed = wednesday();
    world.jobs.push(wed);
    await openCalendar(<CalendarPage />);
    expect(find(`[data-job="${wed.row.id}"]`)).toBeNull();
    const asks = calendarAsks().length;
    const daysOff = sentTo("listTimeOff").length;

    await press(stripDay("23"));
    expect(sentTo("listTimeOff")).toHaveLength(daysOff);
    expect(shown()).toContain("1 job on Wednesday, December 23.");

    expect(block(wed)).toBeTruthy();
    expect(find(`[data-job="${day.omar.row.id}"]`)).toBeNull();
    expect(calendarAsks()).toHaveLength(asks);
    expect(stripWords()[0]).toContain("Today 22");
    expect(pickedDay()).toBe("2026-12-23");

    await press(button("Today"));
    expect(pickedDay()).toBe("2026-12-22");
    expect(block(day.omar)).toBeTruthy();
  });

  it("Given the arrows, then the days move by a week with the same weekday picked, and a past day with no jobs is not free", async () => {
    await openCalendar(<CalendarPage />);
    await press(stripDay("24"));

    await press(named(host, "Previous 7 days"));

    expect(lastCalendarAsk()).toMatchObject({ from: "2026-12-15", days: 7 });
    expect(pickedDay()).toBe("2026-12-17");
    expect(stripWords()[0]).toBe("Tue 15 No jobs");

    await press(named(host, "Next 7 days"));
    expect(pickedDay()).toBe("2026-12-24");
  });

  it("Given a day with only a canceled job, then it is free", async () => {
    await openCalendar(<CalendarPage />, [canceled({ start: "2026-12-23T16:00:00.000Z" })]);

    expect(stripWords()[1]).toBe("Wed 23 Free");
    await press(stripDay("23"));
    expect(shown()).toContain("No jobs on Wednesday, December 23.");
  });

  it("Given tomorrow is picked when midnight comes, then Today still brings the seven days from the new today", async () => {
    await openCalendar(<CalendarPage />);
    await press(stripDay("23"));
    vi.setSystemTime(new Date("2026-12-23T06:01:00.000Z"));
    await wait(60_000);
    expect(stripWords()[0]).toMatch(/^Tue 22/);

    await press(button("Today"));

    expect(stripWords()[0]).toMatch(/^Today 23/);
  });

  it("Given a job waits for an answer, then it says Waiting and does not need a tech", async () => {
    const asked = noTech({ status: "offered" }, 90, 2);
    await openCalendar(<CalendarPage />, [asked]);

    expect(stripWords()[0]).toBe("Today 22 1 job");
    expect(words(block(asked))).toContain("Waiting");
    expect(shown()).not.toContain("needs a tech");
  });
});

describe("Calendar in the new look: the day", () => {
  it("Given a person who does jobs, then No tech is the first column and You the last, with their own initials", async () => {
    auth.userId = DANI;
    await openCalendar(<CalendarPage />);

    expect(columns()).toEqual(["No tech", "Mike Tan", "Carlos Mendez", "You"]);
    expect(headOf("You")).toMatch(/^DR ?You Free now$/);
  });

  it("Given a tech on a job, then the column says when they are free; on another day, how many jobs", async () => {
    auth.userId = DANI;
    await openCalendar(<CalendarPage />);
    expect(headOf("Carlos Mendez")).toMatch(/Free from 4:15 PM$/);

    await press(stripDay("23"));
    expect(headOf("Carlos Mendez")).toMatch(/No jobs$/);
  });

  it("Given two done jobs at the same time, then they are one line whose names open them", async () => {
    const other = {
      ...day.sarah,
      row: {
        ...day.sarah.row,
        id: "11111111-0000-4000-8000-000000000009",
        customerName: "Ben Ortiz",
      },
    };
    await openCalendar(<CalendarPage />, [day.sarah, other]);

    await press(named(host, "2 done, You") ?? named(host, "2 done, Dani Reyes"));
    const names = [...document.querySelectorAll('[role="menuitem"]')].map(words);
    expect(names.sort()).toEqual(["Ben Ortiz, 10:30", "Sarah Miller, 10:30"]);
  });

  it("Given one who works alone, then a column for a job nobody has comes with such a job, and it says Not taken (B1017)", async () => {
    auth.userId = DANI;
    api.answers.getCalendar = (input) =>
      ok({ ...(calendarAnswer(input).value as object), techs: [{ id: DANI, name: "Dani Reyes" }] });
    await openCalendar(<CalendarPage />, [day.omar]);
    expect(columns()).toEqual(["You"]);

    world.jobs = [day.omar, day.kevin];
    await press(named(host, "Next 7 days"));
    await press(button("Today"));
    expect(columns()).toEqual(["Not taken", "You"]);
    expect(words(host)).not.toContain("needs a tech");
  });

  it("Given jobs in each step, then a block is solid in its color and says it in words", async () => {
    const late = jobOf({
      id: "11111111-0000-4000-8000-000000000002",
      start: "2026-12-22T19:30:00.000Z",
      lateSince: "2026-12-22T19:30:00.000Z",
    });
    const over = canceled({ start: "2026-12-22T17:00:00.000Z" });
    world.jobs.push(late, over);
    await openCalendar(<CalendarPage />);

    for (const [one, color, says] of [
      [day.kevin, "bg-step-needs-tech", "Needs a tech"],
      [day.omar, "bg-step-accepted", "Accepted"],
      [late, "bg-step-late", "40 min late"],
      [day.sarah, "color-step-done", "Done, 10:30 AM"],
      [over, "color-step-waiting", "Canceled"],
    ] as const) {
      expect(fillOf(one)).toContain(color);
      expect(words(block(one))).toContain(says);
      // The whole of it is one button.
      expect(block(one).querySelectorAll("button, a")).toHaveLength(1);
    }
    expect(words(block(day.omar))).toBe(
      `Omar Haddad 5:15, ${day.omar.row.jobType.name}, ${day.omar.row.address} Accepted`,
    );
  });

  it("Given a short job that is done right before the next, then they stand side by side, as its words need an hour", async () => {
    const start = "2026-12-22T17:00:00.000Z";
    const short = { ...day.sarah, minutes: 30, row: { ...day.sarah.row, start } };
    const next = jobOf({ id: "11111111-0000-4000-8000-000000000003", start }, 60);
    await openCalendar(<CalendarPage />, [short, next]);

    expect(block(short).getAttribute("data-lane")).toBe("0/2");
    expect(block(next).getAttribute("data-lane")).toBe("1/2");
  });

  it("Given a job is pressed, then its panel opens; a free half hour starts a new job there", async () => {
    const newJob = vi.fn();
    const rows = world.jobs.map(({ row }) => row);
    api.answers.getJobDetail = detailsOf(rows, { techPhone: CARLOS_PHONE });
    await openCalendar(
      <NewJobOpener value={newJob}>
        <CalendarPage />
      </NewJobOpener>,
    );
    await press(column("Mike Tan")?.querySelector('[data-slot][data-start-minute="1080"]') ?? null);
    expect(newJob.mock.lastCall?.[1]).toMatchObject({ scheduledAt: "2026-12-23T00:00:00.000Z" });

    await openJob(day.omar);
    expect(words(dialog()?.querySelector("h2"))).toBe("Omar Haddad");
    expect(words(dialog())).toContain("Change");

    await openJob(day.linda);
    expect(words(dialog())).toContain("Call Carlos");

    await openJob(day.kevin);
    expect(words(dialog()?.querySelector("h2"))).toBe("Kevin Brooks");
    expect(words(dialog())).toContain("Who can take it");
  });
});

describe("Calendar in the new look: the other views and states", () => {
  it("Given Week, then each card says its step, and a press on a day opens it with the same seven days", async () => {
    auth.userId = DANI;
    const wed = wednesday();
    world.jobs.push(wed);
    await openCalendar(<CalendarPage />);
    await showWeek();

    expect(weekRows()).toEqual(["No tech", "Mike Tan", "Carlos Mendez", "You"]);
    expect(words(weekRow("You"))).toContain("Omar Haddad 5:15 Accepted");
    expect(fillOf(wed)).toContain("bg-step-accepted");
    expect(strip()).toEqual([]);

    await press(named(host, "Wed 23"));
    expect(pickedDay()).toBe("2026-12-23");
    expect(stripWords()[0]).toContain("Today 22");
    expect(block(wed)).toBeTruthy();
  });

  it("Given a phone's window, then the seven days stand over the list, whose jobs say their step", async () => {
    auth.userId = DANI;
    setWindowWidth(390);
    await openCalendar(<CalendarPage />);

    expect(strip()).toHaveLength(7);
    expect(words(block(day.omar))).toContain("Accepted");
    expect(block(day.omar).innerHTML).toContain("bg-step-accepted");
    // The hours of the techs over the list, in the same colors.
    const mine = host.querySelector('[role="group"] button[aria-label^="You"]');
    expect(mine?.innerHTML).toContain("bg-step-accepted");
  });

  it("Given a good read is refused later, then the dates show and no day says how full it is any more", async () => {
    await openCalendar(<CalendarPage />);
    expect(stripWords()[0]).toBe("Today 22 1 needs a tech");
    api.answers.getCalendar = () => failed("not_found");
    await wait(REFRESH);

    expect(shown()).toContain("Couldn't load the calendar");
    expect(stripWords()[0]).toBe("Today 22");
    expect(shown()).not.toContain("Omar Haddad");
  });

  it("Given another week loads, then its dates show, and how full a day is comes with the read", async () => {
    await openCalendar(<CalendarPage />);
    api.answers.getCalendar = () => new Promise(() => undefined);
    await press(named(host, "Next 7 days"));

    expect(stripWords()[0]).toBe("Tue 29");
  });

  it("Given no connection after a good read, then the held days and jobs stay under the banner", async () => {
    await openCalendar(<CalendarPage />);
    api.answers.getCalendar = () => failed("service_unavailable");
    await wait(REFRESH);

    expect(shown()).toContain("You're offline");
    expect(stripWords()[0]).toBe("Today 22 1 needs a tech");
    expect(block(day.omar)).toBeTruthy();
  });

  it("Given the look is off, then it is today's page and one day is asked", async () => {
    look.isNew = false;
    await openCalendar(<CalendarPage />);

    expect(strip()).toEqual([]);
    expect(columns()[0]).toBe("Needs a tech");
    expect(lastCalendarAsk()).toMatchObject({ days: 1 });
  });
});
