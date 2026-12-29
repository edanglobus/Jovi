// Spec: agent-os/specs/2026-12-28-1400-servlex-look, "Calendar on the phone" (B909): what the page says and where
// each job stands. The page itself: calendar-new-look.test.ts.
import type { CalendarJob } from "@jovi/shared";
import { describe, expect, it, vi } from "vitest";
import { dayGrid, dotDays, gridTitle, slotAt } from "./day-grid";
import type { DayView } from "./day-list";
import {
  A,
  DANI,
  job,
  kevin,
  linda,
  MIKE,
  NOW,
  NY,
  OWNER,
  omar,
  roles,
  sarah,
  TODAY,
  todaysJobs,
  week,
} from "./fake-week";

const view = (jobs: CalendarJob[] = todaysJobs, parts: Partial<DayView> = {}): DayView => ({
  week: week(jobs),
  timeZone: NY,
  day: TODAY,
  from: TODAY,
  techId: null,
  now: NOW,
  businessId: A,
  businesses: roles({ [A]: OWNER }),
  opens: () => null,
  ...parts,
});
const opens = { onOpen: vi.fn(), onSlot: vi.fn() };
const grid = (shown: DayView, me = "nobody") => {
  const made = dayGrid(shown, me, opens);
  if (!made) throw new Error("no grid");
  return made;
};
const blocks = (shown: DayView) => grid(shown).columns.flatMap(({ jobs }) => jobs);

const names = (shown: DayView, me?: string) => grid(shown, me).columns.map(({ name }) => name);

describe("the title and the seven days", () => {
  it("Given today, then it says Today, the jobs and how many need a tech; another day has its weekday and date", () => {
    expect(gridTitle(view())).toEqual({ title: "Today", line: "5 jobs, 1 needs a tech" });
    const two = [kevin, { ...kevin, id: "k2" }];
    expect(gridTitle(view(two)).line).toBe("2 jobs, 2 need a tech");
    expect(gridTitle(view([sarah]))).toEqual({ title: "Today", line: "1 job" });
    expect(gridTitle(view([]))).toEqual({ title: "Today", line: "No jobs" });
    expect(gridTitle(view([], { day: "2026-12-23" }))).toEqual({
      title: "Wednesday",
      line: "December 23, no jobs",
    });
    expect(gridTitle(view([], { week: undefined })).line).toBe("");
  });

  it("Given the days, then a dot says jobs, or a job that needs a tech, and the words are read aloud", () => {
    const tomorrow = job("d1", { start: "2026-12-23T16:00:00.000Z" });
    const off = job("d2", { start: "2026-12-24T16:00:00.000Z", status: "canceled" });
    const days = dotDays(view([...todaysJobs, tomorrow, off]));

    expect(days.slice(0, 3).map(({ dot }) => dot)).toEqual(["needsTech", "accepted", null]);
    expect(days[0]?.label).toBe("Tuesday, December 22, today, 5 jobs, 1 needs a tech");
    // Only a canceled one: no work.
    expect(days[2]?.label).toBe("Thursday, December 24, no jobs");
  });
});

describe("the columns", () => {
  it("Given a team, then No tech is first and You is last; a tech off that day says so", () => {
    const timeOff = [{ id: "o1", userId: MIKE, firstDay: TODAY, lastDay: "2026-12-24" }];
    const shown = view(todaysJobs, { timeOff });

    expect(names(shown)).toEqual(["No tech", "Dani", "Mike", "Carlos"]);
    expect(names(shown, DANI)).toEqual(["No tech", "Mike", "Carlos", "You"]);
    expect(grid(shown).columns.map(({ under }) => under)).toEqual([
      undefined,
      undefined,
      "Off",
      undefined,
    ]);
  });

  it("Given someone who works alone, then No tech is there only with such a job", () => {
    const alone = (jobs: CalendarJob[]) =>
      view(jobs, { week: week(jobs, { techs: [{ id: DANI, name: "Dani" }] }) });

    expect(names(alone([omar]), DANI)).toEqual(["You"]);
    expect(names(alone([omar, kevin]), DANI)).toEqual(["No tech", "You"]);
  });
});

describe("the jobs", () => {
  const only = (one: CalendarJob, parts?: Partial<DayView>) => blocks(view([one], parts))[0];

  it("Given jobs at each step, then each has its color and its first name, and all is read aloud", () => {
    expect(only(omar)).toMatchObject({
      title: "Omar",
      line: "Rekey",
      color: "accepted",
      isOver: false,
      label: "5:15 PM, Omar Haddad, Rekey, Accepted, Dani",
    });
    expect(only(linda)).toMatchObject({
      color: "late",
      label: "1:30 PM, Linda Park, Rekey, 40 min late, Carlos",
    });
    expect(only({ ...linda, techId: null, status: "new" })?.label).toBe(
      "1:30 PM, Linda Park, Rekey, 40 min late, No tech",
    );
    expect(only(kevin)).toMatchObject({ color: "needsTech" });
    expect(only(sarah)).toMatchObject({ color: "done", isOver: true });
    expect(only({ ...kevin, status: "offered", offeredTo: 2 })).toMatchObject({ color: "waiting" });
    expect(only({ ...omar, status: "canceled" })).toMatchObject({ color: "waiting", isOver: true });
    expect(only({ ...omar, customerName: null })).toMatchObject({
      title: "Rekey",
      line: "Accepted",
    });
  });

  it("Given its time, then it stands there: a done job before its close, a short one as tall as its words", () => {
    // 5:15 PM on hours from 8 AM.
    expect(only(omar)).toMatchObject({ start: 555, minutes: 60, lane: 0, of: 1 });
    // Closed at 10:30 AM after an hour.
    expect(only(sarah)).toMatchObject({ start: 90, minutes: 60 });
    expect(only({ ...omar, minutes: 15 })?.minutes).toBe(48);
  });

  it("Given two short jobs that would cover each other, then they stand side by side", () => {
    const next = { ...job("e1", { start: "2026-12-22T22:35:00.000Z" }), minutes: 15 };
    const both = blocks(view([{ ...omar, minutes: 15 }, next]));
    expect(both.map(({ lane, of }) => [lane, of])).toEqual([
      [0, 2],
      [1, 2],
    ]);
  });

  it("Given a press on a job, then it opens as from Jobs; with nowhere to go it is no button", () => {
    const shown = only(omar, { opens: () => "/job/1" });
    shown?.onPress?.();
    expect(opens.onOpen).toHaveBeenCalledWith("/job/1");
    expect(only(omar)?.onPress).toBeUndefined();
  });
});

describe("the hours", () => {
  it("Given today, then the hours run 8 AM to 8 PM with a line now; another day has no line", () => {
    const today = grid(view());
    expect([today.hours[0], today.hours.at(-1), today.now]).toEqual(["8 AM", "7 PM", 370]);
    expect(grid(view([], { day: "2026-12-23" })).now).toBeNull();
    expect(dayGrid(view([], { week: undefined }), DANI, opens)).toBeNull();
    // 7:45 PM for 15 minutes is drawn past 8 PM.
    const last = { ...job("l1", { start: "2026-12-23T00:45:00.000Z" }), minutes: 15 };
    expect(grid(view([last])).hours.at(-1)).toBe("8 PM");
    const midnight = { ...job("l2", { start: "2026-12-23T04:50:00.000Z" }), minutes: 10 };
    const [late] = blocks(view([midnight]));
    expect([late?.start, late?.minutes]).toEqual([15 * 60 + 12, 48]);
  });

  it("Given an empty place ahead, then New job starts on its half hour with the column's tech; before now nothing opens", () => {
    const [none, dani] = grid(view()).columns;
    opens.onSlot.mockClear();
    // 1:50 PM, already past.
    dani?.onPressAt?.(350);
    expect(opens.onSlot).not.toHaveBeenCalled();
    // 3:40 PM
    dani?.onPressAt?.(460);
    expect(opens.onSlot).toHaveBeenLastCalledWith({
      businessId: A,
      scheduledAt: "2026-12-22T20:30:00.000Z",
      tech: { id: DANI, name: "Dani" },
    });
    none?.onPressAt?.(460);
    expect(opens.onSlot.mock.lastCall?.[0].tech).toBeNull();
  });

  it("Given no right to add a job, then a place opens nothing; without the right to assign, no tech goes with it", () => {
    const as = (...rights: string[]) => view([], { businesses: roles({ [A]: rights }) });
    expect(slotAt(as("job.view_all"), DANI, 17 * 60)).toBeNull();
    expect(slotAt(as("job.view_all", "job.create"), DANI, 17 * 60)).toMatchObject({ tech: null });
  });
});
