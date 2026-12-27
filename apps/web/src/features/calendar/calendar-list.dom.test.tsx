// Spec: agent-os/specs/2026-12-27-1930-calendar-and-jobs (the web calendar in a phone's window). The whole
// page with its hooks; the API and the signed in person are fakes (test/calendar-page.fake.tsx).
// Now is 2:10 PM, Tuesday Dec 22 2026, Chicago.
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import {
  block,
  find,
  openCalendar,
  setUpCalendar,
  showWeek,
  world,
} from "../../../test/calendar-page.fake";
import {
  auth,
  button,
  dialog,
  host,
  OWNER,
  press,
  setWindowWidth,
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
  setWindowWidth(390);
});
afterEach(tearDown);

const shownJobs = () =>
  [...host.querySelectorAll("[data-job]")].map(
    (one) =>
      world.jobs.find((held) => held.row.id === one.getAttribute("data-job"))?.row.customerName,
  );
/** Which is first on the page. */
const isBefore = (one: Element, other: Element) =>
  (one.compareDocumentPosition(other) & Node.DOCUMENT_POSITION_FOLLOWING) !== 0;

describe("calendar in a phone's window", () => {
  it("Given Day, then the jobs are one list by time and no grid, with the finished ones as one line", async () => {
    await openCalendar(<CalendarPage />);

    expect(find("[data-column]")).toBeNull();
    expect(shownJobs()).toEqual(["Linda Park", "Kevin Brooks", "Omar Haddad"]);
    expect(words(button("2 done Show") ?? null)).toBe("2 done Show");
    expect(words(host)).toContain("2:10 PM");
  });

  it("Given the finished jobs, when Show is pressed, then they show before the now line, and Hide puts them away", async () => {
    await openCalendar(<CalendarPage />);

    await press(button("2 done Show"));
    const opened = shownJobs();
    const isOver = isBefore(block(day.sarah), block(day.linda));
    await press(button("2 done Hide"));

    expect(opened).toEqual([
      "James Carter",
      "Sarah Miller",
      "Linda Park",
      "Kevin Brooks",
      "Omar Haddad",
    ]);
    expect(isOver).toBe(true);
    expect(shownJobs()).toHaveLength(3);
  });

  it("Given an accepted job on time, then its status is not said; a late one says so and who does it", async () => {
    await openCalendar(<CalendarPage />);

    expect(words(block(day.omar))).toMatch(/5:15 PM ?Omar Haddad/);
    expect(words(block(day.omar))).not.toContain("Accepted");
    expect(words(block(day.linda))).toContain("On the way");
    expect(words(block(day.linda))).toMatch(/late/);
  });

  it("Given a tech is picked, then only their jobs show, also in Week; Everyone shows all", async () => {
    await openCalendar(<CalendarPage />);

    await press(button("Dani Reyes, 2 jobs"));
    const picked = shownJobs();
    await showWeek();
    const week = shownJobs();
    await press(view("Everyone"));

    expect(picked).toEqual(["Omar Haddad"]);
    expect(week).toEqual(["Omar Haddad"]);
    expect(shownJobs()).toHaveLength(3);
  });

  it("Given Day, then each tech has a line of hours; pressed, only their jobs show, and a day they have none says so", async () => {
    await openCalendar(<CalendarPage />);

    await press(button("Dani Reyes, 2 jobs"));
    const isPicked = button("Dani Reyes, 2 jobs")?.getAttribute("aria-pressed");
    await press(button("Everyone"));
    const all = shownJobs();
    await press(button("Mike Tan, 1 job"));

    expect(isPicked).toBe("true");
    expect(all).toHaveLength(3);
    expect(shownJobs()).toEqual(["James Carter"]);
    expect(words(host)).toContain("No tech");
  });

  it("Given Week, then the seven days from today are there, and a day with no jobs says so", async () => {
    await openCalendar(<CalendarPage />);

    await showWeek();

    const days = [...host.querySelectorAll("h3")].map((one) => words(one));
    expect(days).toHaveLength(7);
    expect(days[0]).toMatch(/^Today/);
    expect(days[1]).toMatch(/^Tomorrow ?No jobs$/);
    expect(days[6]).toMatch(/^Mon, Dec 28/);
  });

  it("Given a job, when it is pressed, then its panel opens; one with no tech has Assign", async () => {
    await openCalendar(<CalendarPage />);

    await press(block(day.omar).querySelector("button"));

    expect(words(dialog()?.querySelector("h2"))).toBe("Omar Haddad");
    expect(words(block(day.kevin))).toContain("Assign");
  });

  it("Given a person who can't assign, then no job has Assign", async () => {
    for (const id of Object.keys(auth.businesses)) {
      auth.businesses[id] = OWNER.filter((action) => action !== "job.assign");
    }

    await openCalendar(<CalendarPage />);

    expect(words(block(day.kevin))).not.toContain("Assign");
  });

  it("Given today shows, then there is no Today button; on another day it brings today back", async () => {
    await openCalendar(<CalendarPage />);
    const here = button("Today");

    await press(button("Next day"));
    await press(button("Today"));

    expect(here).toBeFalsy();
    expect(words(host)).toContain("Tue, Dec 22");
  });
});
