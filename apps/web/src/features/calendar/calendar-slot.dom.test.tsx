// Spec: agent-os/specs/2026-12-23-1932-calendar-empty-slot (B536): what the calendar asks New job for.
// The whole page with its hooks; the API and the signed in person are fakes (test/calendar-page.fake.tsx).
// Now is 2:10 PM, Tuesday Dec 22 2026, Chicago. New job itself: new-job/new-job-slot.dom.test.tsx.
// Assumed markup: a slot is `[data-slot]` in its column, with `data-start-minute` and `data-minutes` as
// a block has. A click on a Week cell (`td[data-day]`) itself is a click on its empty part.
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import {
  block,
  blockButton,
  calendarAnswer,
  canceled,
  column,
  columns,
  jobOf,
  lastCalendarAsk,
  openCalendar,
  openJob,
  setUpCalendar,
  showWeek,
  weekRow,
} from "../../../test/calendar-page.fake";
import {
  A,
  api,
  auth,
  B,
  button,
  DANI,
  dialog,
  freeTechs,
  host,
  inDialog,
  MIKE,
  OWNER,
  ok,
  pickedView,
  press,
  setWindowWidth,
  tearDown,
  wait,
  words,
} from "../../../test/jobs-page.fake";
import { NewJobOpener } from "../ui";
import { CalendarPage } from ".";

vi.mock("../../api", async () => (await import("../../../test/jobs-page.fake")).fakeApi);
vi.mock("../auth", async () => (await import("../../../test/jobs-page.fake")).fakeAuth);

const newJob = vi.fn();
let day: ReturnType<typeof setUpCalendar>;
beforeEach(() => {
  newJob.mockReset();
  day = setUpCalendar();
});
afterEach(tearDown);

const TWO_PM = 14 * 60;
const SIX_PM = 18 * 60;
/** Dani's, Wednesday Dec 23 at 10:00 AM: a day with a job has a grid. */
const wednesday = () => jobOf({ start: "2026-12-23T16:00:00.000Z" }, 60);

const open = (jobs?: Parameters<typeof openCalendar>[1]) =>
  openCalendar(
    <NewJobOpener value={newJob}>
      <CalendarPage />
    </NewJobOpener>,
    jobs,
  );
const slotsIn = (name: string) => [
  ...(column(name)?.querySelectorAll<HTMLElement>("[data-slot]") ?? []),
];
const starts = (name: string) =>
  slotsIn(name).map((one) => Number(one.getAttribute("data-start-minute")));
const slotAt = (name: string, minute: number) =>
  slotsIn(name).find((one) => one.getAttribute("data-start-minute") === String(minute));
const allSlots = () => [...host.querySelectorAll<HTMLElement>("[data-slot]")];
const cell = (name: string, date: string) =>
  weekRow(name)?.querySelector<HTMLElement>(`[data-day="${date}"]`);

describe("calendar slot (Day)", () => {
  it("Given Dec 24 in America/New_York and a browser in another time zone, when Mike's 6:00 PM slot is pressed, then New job opens in the calendar's business with 2026-12-24T23:00:00.000Z and Mike", async () => {
    vi.stubEnv("TZ", "Asia/Tokyo");
    vi.setSystemTime(new Date("2026-12-24T14:00:00.000Z"));
    api.answers.getCalendar = (input) => {
      const { value } = calendarAnswer(input);
      return ok({ ...(value as object), timeZone: "America/New_York" });
    };
    await open([jobOf({ start: "2026-12-24T16:00:00.000Z" }, 60)]);

    await press(slotAt("Mike Tan", SIX_PM));

    expect(lastCalendarAsk()?.from).toBe("2026-12-24");
    expect(newJob.mock.calls).toEqual([
      [undefined, { businessId: A, scheduledAt: "2026-12-24T23:00:00.000Z", techId: MIKE }],
    ]);
  });

  it.each([
    ["back", "2026-11-01", "2026-11-02T00:00:00.000Z"],
    ["ahead", "2027-03-14", "2027-03-14T23:00:00.000Z"],
  ])(
    "Given the day the clocks change (%s), when a 6:00 PM slot is pressed, then New job gets 6:00 PM on the business's clock",
    async (_, date, scheduledAt) => {
      vi.setSystemTime(new Date(`${date}T12:00:00.000Z`));
      await open([jobOf({ start: `${date}T16:00:00.000Z` }, 60)]);

      await press(slotAt("Mike Tan", SIX_PM));

      expect(newJob.mock.calls).toEqual([
        [undefined, { businessId: A, scheduledAt, techId: MIKE }],
      ]);
    },
  );

  it("Given a column, when its slots show, then each is 30 minutes and they fill only the hours on the grid", async () => {
    const halfHours = (from: number, to: number) =>
      Array.from({ length: (to - from) * 2 }, (_, i) => from * 60 + i * 30);
    await open([wednesday()]);
    await press(button("Next day"));
    const usual = starts("Mike Tan");

    // At 6:30 AM, so the grid starts at 6.
    await open([jobOf({ start: "2026-12-23T12:30:00.000Z" }, 60)]);
    await press(button("Next day"));

    expect(usual).toEqual(halfHours(8, 20));
    expect(starts("Mike Tan")).toEqual(halfHours(6, 20));
    expect(new Set(allSlots().map((one) => one.getAttribute("data-minutes")))).toEqual(
      new Set(["30"]),
    );
  });

  it("Given it is 2:10 PM today, when Day shows, then 2:00 PM is no slot and 2:30 PM is; at 2:30 PM it is no slot any more", async () => {
    await open();
    const first = starts("Mike Tan")[0];
    vi.setSystemTime(new Date("2026-12-22T20:29:50.000Z"));

    // The page's clock moves on the minute.
    await wait(60_000);

    expect(first).toBe(TWO_PM + 30);
    expect(starts("Mike Tan")[0]).toBe(TWO_PM + 60);
  });

  it("Given a day before today, when Day shows, then there are no slots", async () => {
    await open([day.omar, jobOf({ start: "2026-12-21T17:00:00.000Z" }, 60)]);
    const today = allSlots().length;

    await press(button("Previous day"));

    expect(today).toBeGreaterThan(0);
    expect(columns()).toContain("Mike Tan");
    expect(allSlots()).toEqual([]);
  });

  it("Given Mike's job from 2:15 to 2:45 PM, when Day shows, then his 2:00 and 2:30 are no slots, his 3:00 is, and Dana's 2:00 is", async () => {
    await open([jobOf({ techId: MIKE, start: "2026-12-23T20:15:00.000Z" }, 30)]);

    await press(button("Next day"));

    const near = (name: string) =>
      starts(name).filter((minute) => minute >= TWO_PM - 30 && minute <= TWO_PM + 60);
    expect(near("Mike Tan")).toEqual([TWO_PM - 30, TWO_PM + 60]);
    expect(near("Dani Reyes")).toEqual([TWO_PM - 30, TWO_PM, TWO_PM + 30, TWO_PM + 60]);
  });

  it("Given Mike's canceled job from 4:00 to 5:00 PM, when Day shows, then its half hours are no slots", async () => {
    await open([canceled({ start: "2026-12-22T22:00:00.000Z" })]);

    expect(starts("Mike Tan")).toContain(15 * 60 + 30);
    expect(starts("Mike Tan")).not.toContain(16 * 60);
    expect(starts("Mike Tan")).not.toContain(16 * 60 + 30);
    expect(starts("Mike Tan")).toContain(17 * 60);
  });

  it("Given a press on a job, when it lands, then the job opens and New job does not", async () => {
    await open();

    await openJob(day.omar);
    const panel = words(dialog());
    const asked = newJob.mock.calls.length;
    await press(slotAt("Dani Reyes", 16 * 60));

    expect(panel).toContain("Omar Haddad");
    expect(asked).toBe(0);
    expect(newJob).toHaveBeenCalledTimes(1);
  });

  it("Given the Needs a tech column, when a slot is pressed, then New job gets the time and no tech", async () => {
    await open();

    await press(slotAt("Needs a tech", SIX_PM));

    expect(newJob.mock.calls).toEqual([
      [undefined, { businessId: A, scheduledAt: "2026-12-23T00:00:00.000Z", techId: null }],
    ]);
  });
});

describe("calendar slot (Week)", () => {
  it("Given Week, when the empty part of a cell is pressed, then that day opens in Day and New job does not open", async () => {
    await open([...Object.values(day), wednesday()]);
    await showWeek();

    // Dani's cell holds a job; Mike's has none.
    await press(cell("Dani Reyes", "2026-12-23"));
    const besideJob = [lastCalendarAsk(), pickedView()];
    await showWeek();
    await press(cell("Mike Tan", "2026-12-23"));

    expect(besideJob).toEqual([expect.objectContaining({ from: "2026-12-23", days: 1 }), ["Day"]]);
    expect(lastCalendarAsk()).toMatchObject({ from: "2026-12-23", days: 1 });
    expect(pickedView()).toEqual(["Day"]);
    expect(newJob).not.toHaveBeenCalled();
  });

  it("Given Week, when a job or its Move is pressed, then the day does not open", async () => {
    api.answers.getFreeTechs = freeTechs;
    await open();
    await showWeek();

    await openJob(day.omar);
    const afterJob = [words(dialog()).includes("Omar Haddad"), pickedView()];
    await press(inDialog("Close"));
    await press(blockButton(day.omar, "Move Omar Haddad"));
    const afterMove = [words(dialog()).includes("Move to another tech"), pickedView()];
    await press(inDialog("Cancel"));
    // The same cell, beside the job.
    await press(block(day.omar).closest<HTMLElement>("[data-day]"));

    expect(afterJob).toEqual([true, ["Week"]]);
    expect(afterMove).toEqual([true, ["Week"]]);
    expect(pickedView()).toEqual(["Day"]);
  });
});

describe("calendar slot (Keyboard)", () => {
  it("Given Day, when Tab is pressed through it, then no slot and no column is a stop, and a screen reader finds no slot", async () => {
    await open();

    const stops = [...host.querySelectorAll<HTMLElement>("*")].filter((one) => one.tabIndex >= 0);
    const slots = allSlots();

    expect(slots.length).toBeGreaterThan(0);
    expect(slots.every((one) => one.closest('[aria-hidden="true"]') !== null)).toBe(true);
    expect(
      stops.filter((one) => one.closest("[data-slot]") || one.matches("[data-column]")),
    ).toEqual([]);
    // Every stop in a column is a job's own.
    expect(
      stops.filter((one) => one.closest("[data-column]") && !one.closest("[data-job]")),
    ).toEqual([]);
  });
});

describe("calendar slot (Permissions)", () => {
  it("Given a person without `job.create` in the calendar's business, when Day shows, then there are no slots", async () => {
    await open();
    const withIt = allSlots().length;
    auth.businesses = { [A]: OWNER, [B]: [...OWNER, "job.create"] };

    await open();

    expect(withIt).toBeGreaterThan(0);
    expect(columns()).toContain("Mike Tan");
    expect(allSlots()).toEqual([]);
  });

  it("Given a person with `job.create` and no `job.assign`, when Mike's slot is pressed, then New job gets only the time", async () => {
    auth.businesses = { [A]: ["job.view_all", "job.create"] };
    await open();

    await press(slotAt("Mike Tan", SIX_PM));

    expect(newJob.mock.calls).toEqual([
      [undefined, { businessId: A, scheduledAt: "2026-12-23T00:00:00.000Z", techId: null }],
    ]);
  });

  it("Given businesses A and B, when a slot of B's calendar is pressed, then New job is asked for B", async () => {
    auth.businesses = { [A]: ["job.create"], [B]: [...OWNER, "job.create"] };
    await open();

    await press(slotAt("Dani Reyes", 16 * 60));

    expect(newJob.mock.calls).toEqual([
      [undefined, { businessId: B, scheduledAt: "2026-12-22T22:00:00.000Z", techId: DANI }],
    ]);
  });
});

// Spec: agent-os/specs/2026-12-27-1930-calendar-and-jobs (E5)
describe("calendar slot in a phone's window", () => {
  beforeEach(() => setWindowWidth(390));

  it("Given Day, when Add a job is pressed, then New job opens at the next whole hour, with the picked tech at their first free one", async () => {
    const busy = jobOf({ start: "2026-12-22T21:00:00.000Z" }, 60);
    await open([busy]);
    await press(button("Add a job"));
    await press(host.querySelector('button[aria-label^="Dani Reyes"]'));
    await press(button("Add a job"));

    expect(newJob.mock.calls.map(([, slot]) => slot)).toEqual([
      { businessId: A, scheduledAt: "2026-12-22T21:00:00.000Z", techId: null },
      { businessId: A, scheduledAt: "2026-12-22T22:00:00.000Z", techId: DANI },
    ]);
  });

  it("Given a day with no jobs, then the note says how to add one there, not to press a free time", async () => {
    await open([]);

    expect(words(host)).toContain("Add a job opens at the next free hour.");
    expect(words(host)).not.toContain("Press a free time");
  });

  it("Given a day that is over, or a person without `job.create`, then there is no Add a job", async () => {
    await open();
    await press(button("Previous day"));
    const before = button("Add a job");
    auth.businesses[A] = OWNER.filter((action) => action !== "job.create");
    await press(button("Today"));

    expect(before).toBeFalsy();
    expect(button("Add a job")).toBeFalsy();
  });
});
