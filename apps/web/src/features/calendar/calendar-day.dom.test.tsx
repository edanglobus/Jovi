// Spec: agent-os/specs/2026-12-23-1500-web-calendar-v4 (Day, Assign and move). The whole page with its
// hooks; the API and the signed in person are fakes (test/calendar-page.fake.tsx, with the assumed markup).
// Now is 2:10 PM, Tuesday Dec 22 2026, Chicago. The Assign drawer itself: hooks/use-assign.dom.test.tsx.
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import {
  block,
  blockButton,
  boardAnswer,
  canceled,
  column,
  columns,
  find,
  headOf,
  jobOf,
  noTech,
  onJob,
  openCalendar,
  setUpCalendar,
  showWeek,
  todayTech,
  world,
} from "../../../test/calendar-page.fake";
import {
  A,
  api,
  auth,
  badgeIn,
  button,
  CARLOS,
  CARLOS_PHONE,
  DANI,
  dialog,
  failed,
  freeTechs,
  host,
  inDialog,
  MIKE,
  ok,
  press,
  sentTo,
  shown,
  tearDown,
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

const firstLine = (one: Parameters<typeof block>[0]) =>
  words(block(one).querySelector("[data-first-line]"));

describe("calendar day columns", () => {
  it("Given today, when Day opens, then Needs a tech is the first column and each tech has one with their number of jobs and free now, free until or busy until", async () => {
    await openCalendar(<CalendarPage />);

    expect(columns()).toEqual(["Needs a tech", "Dani Reyes", "Mike Tan", "Carlos Mendez"]);
    expect(headOf("Needs a tech")).toMatch(/1 job$/);
    expect(headOf("Dani Reyes")).toMatch(/2 jobs, free until 5:15$/);
    expect(headOf("Mike Tan")).toMatch(/1 job, free now$/);
    expect(headOf("Carlos Mendez")).toMatch(/1 job, busy until 4:15$/);
  });

  it("Given a tech whose job now is past its length, then the head says busy now; given one who takes no jobs, then not taking jobs", async () => {
    const over = { ...day.linda, minutes: 30 };
    world.techs = [todayTech(CARLOS, { now: onJob(over) }), todayTech(MIKE, { available: false })];

    await openCalendar(<CalendarPage />, [over]);

    expect(headOf("Carlos Mendez")).toMatch(/1 job, busy now$/);
    expect(headOf("Mike Tan")).toMatch(/No jobs, not taking jobs$/);
  });

  it("Given Today's read fails, when Day shows, then the heads show only the number of jobs", async () => {
    api.answers.getBoard = () => failed("internal");

    await openCalendar(<CalendarPage />);

    expect(headOf("Dani Reyes")).toMatch(/2 jobs$/);
    expect(headOf("Carlos Mendez")).toMatch(/1 job$/);
  });

  it("Given another day, when Day opens, then the heads show only the number of jobs and Today's read is not asked", async () => {
    await openCalendar(<CalendarPage />, [jobOf({ start: "2026-12-23T16:00:00.000Z" })]);
    const before = sentTo("getBoard").length;

    await press(button("Next day"));

    expect(headOf("Dani Reyes")).toMatch(/1 job$/);
    expect(headOf("Mike Tan")).toMatch(/No jobs$/);
    expect(before).toBe(1);
    expect(sentTo("getBoard")).toHaveLength(before);
  });
});

describe("calendar day blocks", () => {
  it("Given a late job, when Day shows, then its block says how late and has Call; with no phone there is no button", async () => {
    const silent = jobOf({
      status: "on_the_way",
      techId: MIKE,
      start: "2026-12-22T19:30:00.000Z",
      lateSince: "2026-12-22T19:30:00.000Z",
    });

    await openCalendar(<CalendarPage />, [day.linda, silent]);

    expect(words(block(day.linda))).toContain("Smart lock install, 410 Lake Ave");
    expect(badgeIn(block(day.linda))).toEqual({ words: "On the way", tone: "info", hollow: true });
    expect(words(block(day.linda))).toContain("40 min late, was 1:30 PM");
    expect(words(blockButton(day.linda, "Call"))).toBe("Call Carlos");
    expect(blockButton(day.linda, "Call")?.getAttribute("href")).toContain(CARLOS_PHONE);
    expect(words(block(silent))).toContain("40 min late, was 1:30 PM");
    expect(blockButton(silent, "Call")).toBeUndefined();
  });

  it("Given a tech on the way long before the start, when Day shows, then the block says for how long and never late", async () => {
    const early = jobOf({ status: "on_the_way", lateSince: "2026-12-22T19:45:00.000Z" });

    await openCalendar(<CalendarPage />, [early]);

    expect(words(block(early))).toContain("On the way for 25 min");
    expect(words(block(early))).not.toMatch(/late/i);
    expect(shown()).not.toMatch(/is late/);
  });

  it("Given a job with no tech that starts today, when Day shows, then its block says in how many minutes; on another day it says Needs a tech", async () => {
    const tomorrow = noTech({ start: "2026-12-23T17:30:00.000Z" });
    await openCalendar(<CalendarPage />, [day.kevin, tomorrow]);
    const today = badgeIn(block(day.kevin));

    await press(button("Next day"));

    expect(today).toEqual({ words: "In 50 min", tone: "warning", hollow: false });
    expect(badgeIn(block(tomorrow)).words).toBe("Needs a tech");
  });

  it("Given a job of an hour or less, when Day shows, then its status is on the first line; given a longer one, then under the job", async () => {
    const short = jobOf({ start: "2026-12-23T01:00:00.000Z" }, 60);

    await openCalendar(<CalendarPage />, [...Object.values(day), short]);

    expect(firstLine(day.sarah)).toMatch(/^Sarah Miller ?Done$/);
    expect(firstLine(day.james)).toBe("James Carter");
    expect(words(block(day.james))).toMatch(/23 Pine Rd ?Done, \d+:\d\d [AP]M$/);
    expect(words(block(day.omar))).toContain("Accepted, 5:15 PM");
    // Beside the title there is no room for the time too.
    expect(firstLine(short)).toMatch(/^Omar Haddad ?Accepted$/);
  });

  it("Given two short jobs one after the other, when Day shows, then they sit side by side and nothing is cut off", async () => {
    const first = jobOf({ start: "2026-12-22T16:00:00.000Z" }, 15);
    const next = jobOf({ start: "2026-12-22T16:15:00.000Z" }, 15);
    const later = jobOf({ start: "2026-12-22T19:00:00.000Z" }, 60);

    await openCalendar(<CalendarPage />, [first, next, later]);

    expect(block(first).getAttribute("data-minutes")).toBe("15");
    expect(block(first).getAttribute("data-lane")).toBe("0/2");
    expect(block(next).getAttribute("data-lane")).toBe("1/2");
    expect(block(later).getAttribute("data-lane")).toBe("0/1");
  });

  it("Given an urgent job offered to 2 techs, when Day shows, then its block says both beside the status", async () => {
    const offered = noTech({ status: "offered", urgent: true }, 90, 2);

    await openCalendar(<CalendarPage />, [offered, day.omar]);

    expect(words(block(offered))).toContain("Urgent");
    expect(words(block(offered))).toContain("Offered to 2 techs");
    expect(words(block(day.omar))).not.toMatch(/urgent|offered/i);
  });

  it("Given a canceled job, when Day shows, then it is there as Canceled with no button, and one with no tech is not said to need a tech", async () => {
    const theirs = canceled({ start: "2026-12-22T17:00:00.000Z" });
    const nobodys = canceled({ start: "2026-12-22T21:00:00.000Z", techId: null, techName: null });

    await openCalendar(<CalendarPage />, [theirs, nobodys]);

    expect(column("Mike Tan")?.contains(block(theirs))).toBe(true);
    expect(column("Needs a tech")?.contains(block(nobodys))).toBe(true);
    for (const one of [theirs, nobodys]) {
      expect(badgeIn(block(one))).toEqual({ words: "Canceled", tone: "danger", hollow: false });
      expect(block(one).querySelectorAll("button, a")).toHaveLength(1);
    }
    expect(words(host.querySelector("header"))).toMatch(/2 jobs today\.$/);
  });

  it("Given a job with no customer name, when Day shows, then the job type is its title", async () => {
    const nameless = jobOf({ customerName: null });

    await openCalendar(<CalendarPage />, [nameless]);

    expect(firstLine(nameless)).toBe("Rekey, 2 locks");
    expect(words(block(nameless))).toContain("5 Hill Dr");
    expect(words(block(nameless)).match(/Rekey/g)).toHaveLength(1);
  });

  // Spec: agent-os/specs/2026-12-23-1432-job-text-and-address-rules (B531)
  it('Given a job with no address, when the web Day block draws, then its second line is the job type alone, or empty when the title says it, with no loose ","', async () => {
    const hidden = jobOf({ address: null });
    const nameless = jobOf({ address: null, customerName: null });

    await openCalendar(<CalendarPage />, [hidden, nameless]);

    const line = (one: typeof hidden) => words(block(one).querySelector("p"));
    expect(firstLine(hidden)).toBe("Omar Haddad");
    expect(line(hidden)).toBe("Rekey, 2 locks");
    expect(firstLine(nameless)).toBe("Rekey, 2 locks");
    expect(line(nameless)).toBe("");
  });
});

describe("calendar day hours", () => {
  it("Given a job at 6:30 AM, when Day shows, then the hours start at 6 AM; without it they run 8 AM to 8 PM", async () => {
    const early = jobOf({ start: "2026-12-22T12:30:00.000Z" });
    await openCalendar(<CalendarPage />, [day.omar]);
    const usual = words(host);

    await openCalendar(<CalendarPage />, [early]);

    expect(usual).toContain("8 AM");
    expect(usual).toContain("8 PM");
    expect(usual).not.toMatch(/7 AM|9 PM/);
    expect(words(host)).toContain("6 AM");
    expect(block(early).getAttribute("data-start-minute")).toBe("390");
  });

  it("Given today, when Day shows, then the now line has the time and is behind the blocks; another day has none", async () => {
    await openCalendar(<CalendarPage />);
    const line = find("[data-now-minute]");
    const time = words(host);
    // Both are placed by their time, so the one later in the page is on top.
    const isBehind =
      line !== null &&
      (line.compareDocumentPosition(block(day.kevin)) & Node.DOCUMENT_POSITION_FOLLOWING) !== 0;

    await press(button("Next day"));

    expect(line?.getAttribute("data-now-minute")).toBe(String(14 * 60 + 10));
    expect(time).toContain("2:10 PM");
    expect(isBehind).toBe(true);
    expect(find("[data-now-minute]")).toBeNull();
  });
});

describe("calendar assign and move", () => {
  it("Given a job with no tech, when Assign is pressed, then who is free shows and picking one assigns it", async () => {
    api.answers.getFreeTechs = freeTechs;
    api.answers.assignJob = () => ok({ job: {}, techNotified: true });
    await openCalendar(<CalendarPage />);

    await press(blockButton(day.kevin, "Assign tech"));
    const free = words(dialog());
    await press(dialog()?.querySelector<HTMLElement>(`[data-tech="${DANI}"]`));
    await press(inDialog("Assign to Dani"));

    expect(free).toContain("Dani");
    expect(free).toContain("Free all day");
    expect(sentTo("assignJob").map(({ input }) => input)).toEqual([
      {
        params: { jobId: day.kevin.row.id },
        body: { businessId: A, techId: DANI, allowOverlap: false },
      },
    ]);
  });

  it("Given a job a tech holds, when Move is pressed in Day or Week, then the Move drawer opens and picking another tech moves it", async () => {
    api.answers.getFreeTechs = freeTechs;
    api.answers.takeBackJob = () => ok({ job: {}, techNotified: true });
    await openCalendar(<CalendarPage />);
    const name = "Move Omar Haddad to another tech";

    await press(blockButton(day.omar, name));
    const inDay = words(dialog());
    await press(inDialog("Cancel"));
    await showWeek();
    await press(blockButton(day.omar, name));
    await press(dialog()?.querySelector<HTMLElement>(`[data-tech="${MIKE}"]`));
    await press(inDialog("Move to Mike"));

    expect(inDay).toContain("Move to another tech");
    expect(sentTo("takeBackJob").map(({ input }) => input)).toEqual([
      {
        params: { jobId: day.omar.row.id },
        body: { businessId: A, techId: MIKE, allowOverlap: false },
      },
    ]);
  });

  it("Given no `job.assign`, when the calendar shows, then no block has Assign or Move", async () => {
    api.answers.getBoard = boardAnswer;
    await openCalendar(<CalendarPage />);
    const before = [blockButton(day.kevin, "Assign"), blockButton(day.omar, "Move")];
    auth.businesses = { [A]: ["job.view_all"] };

    await openCalendar(<CalendarPage />);

    expect(before.every((one) => one !== undefined)).toBe(true);
    expect(blockButton(day.kevin, "Assign")).toBeUndefined();
    expect(blockButton(day.omar, "Move")).toBeUndefined();
  });
});
