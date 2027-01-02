// Spec: agent-os/specs/2026-12-24-0040-phone-calendar-v4 (B506): the week strip, the tech chips, the day as a
// list and the free hours. The read and its states: calendar-read.test.ts. The screen: calendar-screen.test.ts.
//
// Assumed door (`./day-list`). DayView is { week (undefined until read), timeZone, day, techId, now, businessId,
// businesses, opens }; `opens(job)` is the route a press on the job opens, or null.
//   dayTitle(view)    { title, line }
//   weekStrip(view)   { day, weekday, date, count, isShown, isToday, label }[]; count null: nothing under it
//   techChips(view)   { id, label, on }[] for FilterChips, "everyone" first
//   dayRows(view, showsDone)   today's finished jobs are { kind: "done", words, isOpen } until showsDone, else { kind: "job", id, time, half, name, line, tone, look, dot, end, opens }
//                     or { kind: "now", time }
//   emptyDay(view)    null when the day has a job, else { note: { title, body } | null, hours: { label, slot }[] };
//                     a slot is what `newJobParams` takes, null when it can't be pressed
import type { CalendarJob } from "@jovi/shared";
import { describe, expect, it } from "vitest";
import {
  addSlot,
  type DayView,
  dayBoard,
  dayRows,
  dayTitle,
  emptyDay,
  freeDay,
  techChips,
  weekStrip,
} from "./day-list";
import {
  A,
  CARLOS,
  DANI,
  james,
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

const WEDNESDAY = "2026-12-23";
const view = (parts: Partial<DayView> = {}): DayView => ({
  week: week(),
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
const ofJobs = (...jobs: CalendarJob[]) => view({ week: week(jobs) });

/** The rows as names, with the now line in its place; finished jobs are opened. */
const nameOf = (row: ReturnType<typeof dayRows>[number]) => {
  if (row.kind === "now") return row.time;
  return row.kind === "done" ? null : row.name;
};
const order = (shown: DayView) =>
  dayRows(shown, true)
    .map(nameOf)
    .filter((name) => name !== null);
/** The only job's card. */
function card(only: CalendarJob, parts: Partial<DayView> = {}) {
  const [row] = dayRows({ ...ofJobs(only), ...parts }).filter((one) => one.kind === "job");
  if (!row) throw new Error("no card for the job");
  return row;
}
const counts = (shown: DayView) => weekStrip(shown).map((day) => day.count);
const chipLabels = (shown: DayView) => techChips(shown).map((chip) => chip.label);
const chipsOn = (shown: DayView) =>
  techChips(shown)
    .filter((chip) => chip.on)
    .map((chip) => chip.label);

const mondays = [
  job("d1", { start: "2026-12-21T15:00:00.000Z" }),
  job("d2", { start: "2026-12-21T17:00:00.000Z", techId: MIKE }),
];
const wednesdays = job("d3", {
  start: "2026-12-23T15:00:00.000Z",
  techId: MIKE,
  customerName: "Ana Diaz",
});
const fullWeek = () => view({ week: week([...mondays, ...todaysJobs, wednesdays]) });

describe("week strip and title", () => {
  it("Given a week, then the strip has seven days from the first one with each day's count, and nothing under a day with no jobs", () => {
    const strip = weekStrip(fullWeek());

    expect(strip.map((day) => `${day.weekday} ${day.date}`)).toEqual([
      "Tue 22",
      "Wed 23",
      "Thu 24",
      "Fri 25",
      "Sat 26",
      "Sun 27",
      "Mon 28",
    ]);
    expect(strip.map((day) => day.count)).toEqual(["5", "1", null, null, null, null, null]);
  });

  it('Given a day, then the title is its weekday and the line says "December 22, 5 jobs", "1 job" or "no jobs"', () => {
    const shown = fullWeek();

    const titles = [TODAY, WEDNESDAY, "2026-12-24"].map((day) => dayTitle({ ...shown, day }));

    expect(titles).toEqual([
      { title: "Tuesday", line: "December 22, 5 jobs" },
      { title: "Wednesday", line: "December 23, 1 job" },
      { title: "Thursday", line: "December 24, no jobs" },
    ]);
  });

  it("Given another day of the week, when it is pressed, then its jobs show", () => {
    const pressed = { ...fullWeek(), day: WEDNESDAY };

    const strip = weekStrip(pressed);

    expect(order(pressed)).toEqual(["Ana Diaz"]);
    expect(strip.filter((day) => day.isShown).map((day) => day.day)).toEqual([WEDNESDAY]);
    expect(strip.filter((day) => day.isToday).map((day) => day.day)).toEqual([TODAY]);
  });

  it("Given a job at 11:30 PM business time, then it is on that business day, also when UTC or the phone has the next one", () => {
    const late = job("d4", { start: "2026-12-23T04:30:00.000Z", customerName: "Night Owl" });
    // 11:45 PM on the 22nd in New York: the 23rd in UTC.
    const shown = { ...ofJobs(late), now: new Date("2026-12-23T04:45:00.000Z") };

    const strip = weekStrip(shown);

    expect(order(shown)).toEqual(["Night Owl", "11:45 PM"]);
    expect(order({ ...shown, day: WEDNESDAY })).toEqual([]);
    expect(strip.map((day) => day.count)).toEqual(["1", null, null, null, null, null, null]);
    expect(strip.filter((day) => day.isToday).map((day) => day.day)).toEqual([TODAY]);
  });

  it('Given a day in the strip, then it is read with its full date, "today" when it is, its count, and if it is the day shown', () => {
    const strip = weekStrip({ ...fullWeek(), day: WEDNESDAY });

    expect(strip.slice(0, 3).map((day) => day.label)).toEqual([
      "Tuesday, December 22, today, 5 jobs",
      "Wednesday, December 23, 1 job",
      "Thursday, December 24, no jobs",
    ]);
    expect(strip.map((day) => day.isShown)).toEqual([
      false,
      true,
      false,
      false,
      false,
      false,
      false,
    ]);
  });

  it("Given a week that is not read, then the strip and the title stay, with no count said", () => {
    const shown = view({ week: undefined });

    const strip = weekStrip(shown);

    expect(strip.map((day) => day.date)).toEqual(["22", "23", "24", "25", "26", "27", "28"]);
    expect(strip.map((day) => day.count)).toEqual(Array(7).fill(null));
    expect(strip[0]?.label).toBe("Tuesday, December 22, today");
    expect(dayTitle(shown)).toEqual({ title: "Tuesday", line: "December 22" });
  });
});

describe("filter by tech", () => {
  it("Given a tech is picked, when the day shows, then only their jobs show; Everyone brings all back", () => {
    const danis = order(view({ techId: DANI }));
    const all = order(view({ techId: null }));

    expect(danis).toEqual(["Sarah Miller", "2:10 PM", "Omar Haddad"]);
    expect(all).toEqual([
      "James Carter",
      "Sarah Miller",
      "Linda Park",
      "2:10 PM",
      "Kevin Brooks",
      "Omar Haddad",
    ]);
  });

  it("Given the chips, then each tech has the count of that day's jobs, and only the name at 0", () => {
    const today = techChips(fullWeek());
    const wednesday = chipLabels({ ...fullWeek(), day: WEDNESDAY });

    expect(today).toEqual([
      { id: "everyone", label: "Everyone", on: true },
      { id: DANI, label: "Dani 2", on: false },
      { id: MIKE, label: "Mike 1", on: false },
      { id: CARLOS, label: "Carlos 1", on: false },
    ]);
    expect(wednesday).toEqual(["Everyone", "Dani", "Mike 1", "Carlos"]);
  });

  // Spec: agent-os/specs/2026-12-26-0100-team-notes-days-off (B624)
  it("Given a tech who is off, then their chip says so on those days, and the title until when once they are picked", () => {
    const timeOff = [{ id: DANI, userId: MIKE, firstDay: "2026-12-22", lastDay: "2027-01-02" }];
    const today = { ...fullWeek(), timeOff };

    expect(chipLabels(today)).toEqual(["Everyone", "Dani 2", "Mike 1, off", "Carlos 1"]);
    expect(chipLabels({ ...today, day: "2026-12-21" }).join()).not.toContain("off");
    expect(dayTitle({ ...today, techId: MIKE }).line).toBe("December 22, 1 job, off through Jan 2");
    expect(dayTitle(today).line).not.toContain("off");
  });

  it("Given a tech is picked, then the title and the strip count only their jobs, and the chips keep every tech's count", () => {
    const danis = { ...fullWeek(), techId: DANI };

    expect(dayTitle(danis).line).toBe("December 22, 2 jobs");
    expect(counts(danis)).toEqual(["2", null, null, null, null, null, null]);
    expect(chipLabels(danis)).toEqual(["Everyone", "Dani 2", "Mike 1", "Carlos 1"]);
    expect(chipsOn(danis)).toEqual(["Dani 2"]);
  });

  it("Given a picked tech who is no longer in the answer, then Everyone is on and all jobs show", () => {
    const gone = view({ techId: "0193b6a0-7c00-7000-8000-0000000000ff" });

    expect(chipsOn(gone)).toEqual(["Everyone"]);
    expect(dayTitle(gone).line).toBe("December 22, 5 jobs");
    expect(order(gone)).toHaveLength(6);
  });
});

describe("the day as a list", () => {
  it("Given today, when the list shows, then the now line sits between past and coming jobs; other days have none", () => {
    const today = dayRows(fullWeek(), true);
    const otherDay = dayRows({ ...fullWeek(), day: WEDNESDAY });

    expect(today.map((row) => row.kind)).toEqual([
      "done",
      "job",
      "job",
      "job",
      "now",
      "job",
      "job",
    ]);
    expect(today[4]).toEqual({ kind: "now", time: "2:10 PM" });
    expect(otherDay.map((row) => row.kind)).toEqual(["job"]);
  });

  it("Given a job done before its planned day, then its card says that day too (B627)", () => {
    const early = kevin;

    const shown = card({ ...early, status: "done", plannedStart: "2026-12-27T18:00:00.000Z" });

    expect(shown.line).toMatch(/Done, Originally Dec 27$/);
  });

  it("Given today with every job past, or none yet started, then the now line is last, or first", () => {
    const allPast = order(ofJobs(james, sarah));
    const noneStarted = order(ofJobs(kevin, omar));

    expect(allPast).toEqual(["James Carter", "Sarah Miller", "2:10 PM"]);
    expect(noneStarted).toEqual(["2:10 PM", "Kevin Brooks", "Omar Haddad"]);
  });

  it("Given jobs of a day, then they are by start time, each with its time and AM or PM in the business time zone", () => {
    const mixed = ofJobs(omar, linda, james, kevin, sarah);

    const times = dayRows(mixed, true).flatMap((row) =>
      row.kind === "job" ? [`${row.time} ${row.half}`] : [],
    );

    expect(times).toEqual(["9:00 AM", "10:30 AM", "1:30 PM", "3:00 PM", "5:15 PM"]);
  });

  it('Given a late job, then the line says "On the way, 40 min late" as an error; on the way before its start, how long, and not late', () => {
    const early = job("d5", {
      status: "on_the_way",
      start: "2026-12-22T20:15:00.000Z",
      lateSince: "2026-12-22T18:05:00.000Z",
    });

    expect(card(linda)).toMatchObject({ line: "On the way, 40 min late", tone: "error" });
    expect(card(early)).toMatchObject({ line: "On the way for 1 h 5 min", tone: "warning" });
  });

  it("Given a late job that is not on the way yet, then its own status word stays before how late it is", () => {
    const notLeft = { ...linda, status: "accepted" } as const;

    expect(card(notLeft)).toMatchObject({ line: "Accepted, 40 min late", tone: "error" });
  });

  it.each([
    ["accepted", "1 Main St", null],
    ["on_the_way", "1 Main St", "On the way"],
    ["arrived", "1 Main St", "Arrived"],
    ["done", "1 Main St, Done", null],
    ["canceled", "1 Main St, Canceled", null],
  ] as const)(
    "Given any other job (%s), then the card's line says the street: %s, and what goes on now on its own: %s",
    (status, line, now) => {
      expect(card(job("d6", { status }))).toMatchObject({ line, status: now, tone: "neutral" });
    },
  );

  it.each(["new", "offered"] as const)(
    "Given a job with no tech (%s), then the line says Needs a tech as a warning, on a card of its own look",
    (status) => {
      expect(card({ ...kevin, status })).toMatchObject({
        line: "1 Main St, Needs a tech",
        tone: "warning",
        look: "needsTech",
      });
    },
  );

  it("Given a done or canceled job, then its card is gray, and a canceled one has a red dot", () => {
    const canceled = card(job("d7", { status: "canceled" }));

    expect(card(james)).toMatchObject({ look: "closed", dot: false });
    expect(canceled).toMatchObject({ look: "closed", dot: true });
    expect(card(omar)).toMatchObject({ look: "open", dot: false });
  });

  it("Given a job without a customer name, then the job type is its name, with the address in the line when there is one", () => {
    const noName = { ...omar, customerName: null };

    expect(card(noName)).toMatchObject({ name: "Rekey", line: "1 Main St" });
    expect(card({ ...noName, address: "" })).toMatchObject({ name: "Rekey", line: "Accepted" });
    expect(card({ ...kevin, customerName: null })).toMatchObject({
      name: "Car key",
      line: "1 Main St, Needs a tech",
    });
  });

  it('Given a job of an erased tech, then the tech is "Removed person"', () => {
    // The API names an erased tech with empty text.
    const erased = view({ week: week([omar], { techs: [{ id: DANI, name: "" }] }) });

    const [, row] = dayRows(erased);

    expect(row).toMatchObject({ end: { kind: "tech", name: "Removed person" } });
    expect(chipLabels(erased)).toEqual(["Everyone", "Removed person 1"]);
  });

  it("Given a job with a tech, then the tech is at its end; a canceled one with no tech has nothing there", () => {
    const canceled = job("d8", { status: "canceled", techId: null });

    expect(card(linda).end).toEqual({ kind: "tech", name: "Carlos" });
    expect(card(canceled).end).toBeNull();
  });

  it('Given a job with no tech, when Assign is pressed, then the "Who should take it?" sheet opens', () => {
    const { end } = card(kevin);

    expect(end).toMatchObject({
      kind: "assign",
      label: "Assign",
      route: { pathname: "/who-takes-it/[jobId]", params: { jobId: kevin.id, businessId: A } },
    });
  });

  it("Given two jobs with no tech, then each Assign is read with the job it is about", () => {
    const other = { ...kevin, id: omar.id, customerName: "Ana Diaz" };

    const names = dayRows(ofJobs(kevin, other)).flatMap((row) =>
      row.kind === "job" && row.end?.kind === "assign" ? [row.end.name] : [],
    );

    expect(names).toHaveLength(2);
    expect(names[0]).toMatch(/^Assign .*Kevin Brooks/);
    expect(names[1]).toMatch(/^Assign .*Ana Diaz/);
  });

  it("Given a card, when pressed, then the job opens as it does from Jobs; a job that opens nothing there is no button", () => {
    const route = (one: CalendarJob) => ({
      pathname: "/past-job/[jobId]",
      params: { jobId: one.id },
    });
    const opens = (one: CalendarJob) => (one.status === "canceled" ? null : route(one));
    const canceled = job("d9", { status: "canceled" });

    expect(card(james, { opens }).opens).toEqual(route(james));
    expect(card(canceled, { opens }).opens).toBeNull();
  });

  it("Given no `job.assign`, then no card has Assign", () => {
    const businesses = roles({ [A]: OWNER.filter((action) => action !== "job.assign") });

    expect(card(kevin, { businesses }).end).toBeNull();
    expect(card(kevin, { businesses }).line).toBe("1 Main St, Needs a tech");
  });
});

// Spec: agent-os/specs/2026-12-27-1930-calendar-and-jobs
describe("finished jobs of today", () => {
  const kinds = (shown: DayView, isOpen = false) => dayRows(shown, isOpen).map((row) => row.kind);

  it("Given jobs still to do, then the finished ones are one line over them, and a press shows them in their place", () => {
    expect(dayRows(view())[0]).toEqual({ kind: "done", words: "2 done", isOpen: false });
    expect(kinds(view())).toEqual(["done", "job", "now", "job", "job"]);
    expect(dayRows(view(), true)[0]).toMatchObject({ isOpen: true });
    expect(order(view()).slice(0, 3)).toEqual(["James Carter", "Sarah Miller", "Linda Park"]);
  });

  it("Given only finished jobs, or another day, then they all show and there is no such line", () => {
    const tomorrow = { ...view(), now: new Date("2026-12-23T19:10:00.000Z") };

    expect(kinds(ofJobs(james, sarah))).toEqual(["job", "job", "now"]);
    expect(kinds(tomorrow)).toEqual(["job", "job", "job", "job", "job"]);
  });

  it("Given a canceled job later today, then it stays after the now line", () => {
    const later = { ...omar, status: "canceled" } as const;

    expect(kinds(ofJobs(james, later, kevin))).toEqual(["done", "now", "job", "job"]);
  });
});

describe("add a job", () => {
  const startOf = (shown: DayView) => addSlot(shown)?.scheduledAt;

  it("Given today, then it starts at the next whole hour, with the picked tech; on a day ahead at 9 AM", () => {
    expect(addSlot(view({ techId: DANI }))).toEqual({
      businessId: A,
      scheduledAt: "2026-12-22T20:00:00.000Z",
      tech: { id: DANI, name: "Dani" },
    });
    expect(startOf(view({ day: WEDNESDAY }))).toBe("2026-12-23T14:00:00.000Z");
  });

  it("Given the picked tech has a job then, then it starts at their first free hour; with everyone, at the next one", () => {
    // 3:00 PM to 4:30 PM in New York.
    const busy = job("c8", { start: "2026-12-22T20:00:00.000Z", minutes: 90 });

    expect(startOf(view({ week: week([busy]), techId: DANI }))).toBe("2026-12-22T22:00:00.000Z");
    expect(startOf(ofJobs(busy))).toBe("2026-12-22T20:00:00.000Z");
  });

  it("Given a past day, the last hour of today, or no `job.create`, then there is nothing to press", () => {
    // 11:30 PM in New York.
    const night = new Date("2026-12-23T04:30:00.000Z");

    expect(addSlot(view({ day: "2026-12-21" }))).toBeNull();
    expect(addSlot(view({ now: night }))).toBeNull();
    expect(addSlot(view({ businesses: roles({ [A]: ["job.view_all"] }) }))).toBeNull();
  });
});

// Spec: agent-os/specs/2026-12-27-1930-calendar-and-jobs
describe("the techs' hours", () => {
  it("Given a day, then each tech is a line read aloud with their jobs, under what needs a tech", () => {
    const board = dayBoard(view({ techId: MIKE }));

    expect(board?.hours[0]).toEqual({ text: "8 AM", at: 0 });
    expect(board?.lines.map(({ label, isPicked }) => [label, isPicked])).toEqual([
      ["No tech, 1 job", false],
      ["Dani, 2 jobs", false],
      ["Mike, 1 job", true],
      ["Carlos, 1 job", false],
    ]);
  });

  it("Given a tech off that day, then their line says so", () => {
    const timeOff = [
      { id: "0193b6a0-7c00-7000-8000-0000000000d1", userId: MIKE, firstDay: TODAY, lastDay: TODAY },
    ];

    const [mike] = dayBoard(view({ timeOff }))?.lines.filter((line) => line.techId === MIKE) ?? [];

    expect(mike).toMatchObject({ isOff: true, label: "Mike, 1 job, Off" });
  });

  it("Given no week yet, or a day with no jobs, then there is none and the chips show", () => {
    expect(dayBoard(view({ week: undefined }))).toBeNull();
    expect(dayBoard(ofJobs())).toBeNull();
  });
});

describe("a day with no jobs", () => {
  const hoursOf = (shown: DayView) => emptyDay(shown)?.hours ?? [];
  const pressable = (shown: DayView) =>
    hoursOf(shown)
      .filter((hour) => hour.slot !== null)
      .map((hour) => hour.label);
  const HOURS = [
    ...["8 AM", "9 AM", "10 AM", "11 AM", "12 PM", "1 PM", "2 PM"],
    ...["3 PM", "4 PM", "5 PM", "6 PM", "7 PM", "8 PM"],
  ];

  it('Given a day with no jobs, then the strip, the techs and the hours 8 AM to 8 PM stay, with "Nothing booked yet" and "Press a free time to add a job there."', () => {
    const shown = { ...ofJobs(), day: WEDNESDAY };

    const empty = emptyDay(shown);

    expect(empty?.note).toEqual({
      title: "Nothing booked yet",
      body: "Press a free time to add a job there.",
    });
    expect(empty?.hours.map((hour) => hour.label)).toEqual(HOURS);
    expect(pressable(shown)).toEqual(HOURS);
    expect(weekStrip(shown)).toHaveLength(7);
    expect(chipLabels(shown)).toEqual(["Everyone", "Dani", "Mike", "Carlos"]);
  });

  it("Given a picked tech with no jobs that day, then that tech's hours are free, though another has jobs", () => {
    const shown = { ...fullWeek(), day: WEDNESDAY, techId: DANI };

    expect(pressable(shown)).toEqual(HOURS);
    expect(emptyDay({ ...shown, techId: MIKE })).toBeNull();
    expect(emptyDay({ ...shown, techId: null })).toBeNull();
  });

  it("Given today, then an hour that already started can't be pressed", () => {
    const twoTen = pressable(ofJobs());
    // 3:00 PM sharp: that hour just started.
    const three = pressable({ ...ofJobs(), now: new Date("2026-12-22T20:00:00.000Z") });

    expect(twoTen).toEqual(["3 PM", "4 PM", "5 PM", "6 PM", "7 PM", "8 PM"]);
    expect(three).toEqual(["4 PM", "5 PM", "6 PM", "7 PM", "8 PM"]);
  });

  it("Given today with no hour left, then there is no note and no hour to press", () => {
    // 9:00 PM in New York.
    const evening = { ...ofJobs(), now: new Date("2026-12-23T02:00:00.000Z") };

    expect(emptyDay(evening)?.note).toBeNull();
    expect(pressable(evening)).toEqual([]);
  });

  it("Given a past day with no jobs, then there is no note and no hour to press", () => {
    const monday = { ...ofJobs(), day: "2026-12-21" };

    expect(emptyDay(monday)?.note).toBeNull();
    expect(hoursOf(monday).map((hour) => hour.label)).toEqual(HOURS);
    expect(pressable(monday)).toEqual([]);
  });

  it("Given a day with only a canceled job, then its card shows and not the empty day", () => {
    const shown = ofJobs(job("e1", { status: "canceled", customerName: "Pat Lee" }));

    expect(emptyDay(shown)).toBeNull();
    expect(order(shown)).toContain("Pat Lee");
    expect(dayTitle(shown).line).toBe("December 22, 1 job");
  });

  it("Given no `job.create`, then an empty day has no note and no hour to press", () => {
    const businesses = roles({ [A]: ["job.view_all", "job.assign"] });
    const shown = { ...ofJobs(), day: WEDNESDAY, businesses };

    expect(emptyDay(shown)?.note).toBeNull();
    expect(hoursOf(shown).map((hour) => hour.label)).toEqual(HOURS);
    expect(pressable(shown)).toEqual([]);
  });
});

// Spec: agent-os/specs/2027-01-02-0800-built-app-review (B1017)
describe("whose free day it is", () => {
  const free = (me: string) => freeDay({ ...ofJobs(), techId: MIKE, me })?.body;

  it("Given the person's own free day, then it speaks to them, not of them", () => {
    expect(free(MIKE)).toBe("You have no jobs. Add one and it shows here.");
    expect(free(DANI)).toBe("Mike has no jobs. Add one and it shows here.");
  });
});
