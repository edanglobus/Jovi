// Spec: agent-os/specs/2026-12-14-2350-web-calendar and agent-os/specs/2026-12-15-0010-web-week-view.
// Design: design/web/dispatch-board (Day by technician), design/web/02-dispatch-board-owner-and-
// dispatcher (Loading, Empty, Offline) and design/web/calendar-week-and-assign (Week, Day / Error).
// CalendarPanel is the page without hooks: data and state come in as props.
// Assumed markup: a Day column is `data-column="<name>"`, a Week column is `data-day="<yyyy-mm-dd>"`;
// a block inside it carries `data-job` (id), `data-start-minute`, `data-minutes`, `data-look`; the
// now line carries `data-now-minute`; today's head has `aria-current="date"`; the switch buttons
// "Day" and "Week" carry `aria-pressed`; the tech filter is a `<select>` ("All techs").
import { type Calendar, type CalendarJob, weekStart } from "@jovi/shared";
import type { ComponentProps } from "react";
import { renderToString } from "react-dom/server";
import { describe, expect, it, vi } from "vitest";
import {
  allOf,
  buttonNamed,
  expand,
  fire,
  type HostElement,
  textOf,
  wordsOn,
} from "../../../../test/react-tree";
import { CalendarPanel } from "..";
import type { CalendarPageState } from "../calendar";

type PanelProps = ComponentProps<typeof CalendarPanel>;

const CARLOS = "0193b6a0-7c00-7000-8000-0000000000a1";
const DANI = "0193b6a0-7c00-7000-8000-0000000000a2";
// 14:40 in Chicago on 2026-12-11.
const NOW = new Date("2026-12-11T20:40:00Z");

let next = 0;
const job = (parts: Partial<CalendarJob> = {}): CalendarJob => {
  next += 1;
  return {
    id: `0193b6a0-7c00-7000-8000-${String(next).padStart(12, "0")}`,
    status: "accepted",
    urgent: false,
    techId: DANI,
    jobType: { name: "Car lockout", icon: "car" },
    address: "1 Main St",
    start: "2026-12-11T16:00:00.000Z", // 10:00 in Chicago
    minutes: 60,
    quotedPriceCents: null,
    offeredTo: 0,
    customerName: null,
    lateSince: null,
    techPhone: null,
    ...parts,
  };
};

const calendar = (jobs: CalendarJob[], from = "2026-12-11"): Calendar => ({
  timeZone: "America/Chicago",
  from,
  days: 1,
  techs: [
    { id: CARLOS, name: "Carlos" },
    { id: DANI, name: "Dani" },
  ],
  jobs,
});

const props = (overrides: Partial<PanelProps> = {}): PanelProps => ({
  calendar: calendar([job()]) as Calendar | undefined,
  state: "ready" as CalendarPageState,
  now: NOW,
  view: "day",
  day: "2026-12-11",
  techId: null,
  onDay: () => undefined,
  onView: () => undefined,
  onTech: () => undefined,
  onRetry: () => undefined,
  ...overrides,
});

const page = (overrides: Partial<PanelProps> = {}) =>
  renderToString(<CalendarPanel {...props(overrides)} />);
const treeOf = (overrides: Partial<PanelProps> = {}) =>
  expand(<CalendarPanel {...props(overrides)} />);

const column = (tree: HostElement[], name: string) =>
  allOf(tree).find((element) => element.props["data-column"] === name);
const blocksIn = (element: HostElement | undefined) =>
  element ? allOf(element.children).filter((child) => child.props["data-job"] !== undefined) : [];

describe("calendar page day grid", () => {
  it("Given a calendar with techs Carlos and Dani and no jobs, when the page shows, then the columns read Needs a tech, Carlos, Dani in that order", () => {
    const words = wordsOn(page({ calendar: calendar([]) }));

    // The last one is the column: the legend above says Needs a tech too.
    const at = ["Needs a tech", "Carlos", "Dani"].map((name) => words.lastIndexOf(name));

    expect(at.every((index) => index > -1)).toBe(true);
    expect(at).toEqual([...at].sort((a, b) => a - b));
  });

  it("Given a job accepted by Dani at 10:00 business time for 60 minutes, when the page shows, then its block is in Dani's column from 10 AM to 11 AM with the job type name and address", () => {
    const tree = treeOf();

    const [block] = blocksIn(column(tree, "Dani"));

    expect(block?.props["data-start-minute"]).toBe(600);
    expect(block?.props["data-minutes"]).toBe(60);
    expect(wordsOn(renderToString(<CalendarPanel {...props()} />))).toEqual(
      expect.arrayContaining(["Car lockout", "1 Main St", "10 AM", "11 AM"]),
    );
    expect(blocksIn(column(tree, "Carlos"))).toHaveLength(0);
  });

  it("Given a job not taken yet (new or offered), when the page shows, then it is in the Needs a tech column with that look", () => {
    const tree = treeOf({ calendar: calendar([job({ status: "offered", techId: null })]) });

    const [block] = blocksIn(column(tree, "Needs a tech"));

    expect(block?.props["data-look"]).toBe("needs_tech");
  });

  it("Given jobs accepted, on the way, arrived and done, when their blocks show, then they have the looks of their own words, and the legend lists the five words", () => {
    const jobs = (["accepted", "on_the_way", "arrived", "done"] as const).map((status, i) =>
      job({ status, start: `2026-12-11T${String(14 + i * 2)}:00:00.000Z` }),
    );

    const tree = treeOf({ calendar: calendar(jobs) });
    const words = wordsOn(page({ calendar: calendar(jobs) }));

    expect(blocksIn(column(tree, "Dani")).map((block) => block.props["data-look"])).toEqual([
      "accepted",
      "on_the_way",
      "arrived",
      "done",
    ]);
    for (const look of ["Needs a tech", "Accepted", "On the way", "Arrived", "Done"]) {
      expect(words).toContain(look);
    }
  });

  // Spec: agent-os/specs/2026-12-23-1331-one-status-word (B481).
  it("Given the calendar, when Day or Week shows, then the column and line of jobs with no tech say Needs a tech and the legend has the shared words", () => {
    const open = job({ status: "offered", techId: null, start: "2026-12-11T21:00:00.000Z" });
    const week = { ...calendar([open], "2026-12-07"), days: 7 };

    const tree = treeOf({ calendar: calendar([open]) });
    const day = wordsOn(page({ calendar: calendar([open]) }));
    const weekly = wordsOn(page({ calendar: week, view: "week" }));
    const empty = wordsOn(page({ calendar: calendar([]), state: "empty" }));

    expect(blocksIn(column(tree, "Needs a tech"))).toHaveLength(1);
    expect(weekly).toContain("Needs a tech · 3:00");
    for (const words of [day, weekly]) {
      expect(words.join(" | ")).toContain("Needs a tech | Accepted | On the way | Arrived | Done");
    }
    expect([...day, ...weekly, ...empty].join(" | ")).not.toMatch(/unassigned/i);
  });

  it("Given no job before 8 AM or after 8 PM, when the grid shows, then the hours run 8 AM to 8 PM; given a job 6:30 to 7:30 AM, then the hours start at 6 AM", () => {
    const early = job({ start: "2026-12-11T12:30:00.000Z" }); // 6:30 in Chicago

    const normal = wordsOn(page());
    const withEarly = wordsOn(page({ calendar: calendar([early]) }));

    expect(normal).toContain("8 AM");
    expect(normal).toContain("8 PM");
    expect(normal).not.toContain("7 AM");
    expect(normal).not.toContain("9 PM");
    expect(withEarly).toContain("6 AM");
  });

  it("Given an urgent job, when its block shows, then it is marked urgent", () => {
    const urgent = wordsOn(page({ calendar: calendar([job({ urgent: true })]) }));
    const calm = wordsOn(page());

    expect(urgent).toContain("Urgent");
    expect(calm).not.toContain("Urgent");
  });
});

describe("calendar page day and now", () => {
  it("Given the shown day is today in the business time zone, when the page draws at 14:40 there, then a now line shows at 2:40 PM with the time; on another day there is none", () => {
    const today = renderToString(<CalendarPanel {...props()} />);
    const other = page({ calendar: calendar([job()], "2026-12-12") });

    expect(wordsOn(today)).toContain("2:40 PM");
    expect(today).toContain('data-now-minute="880"');
    expect(wordsOn(other)).not.toContain("2:40 PM");
    expect(other).not.toContain("data-now-minute");
  });

  it('Given a calendar for 2026-12-10, when the toolbar shows, then it reads "Thursday, Dec 10" whatever the browser\'s time zone', () => {
    expect(wordsOn(page({ calendar: calendar([], "2026-12-10") }))).toContain("Thursday, Dec 10");
  });

  it("Given the back or ahead arrow, when the owner presses it, then the calendar for the day before or after is asked", () => {
    const onDay = vi.fn();
    const tree = treeOf({ onDay });

    fire(buttonNamed(tree, "Previous day"), "onClick");
    fire(buttonNamed(tree, "Next day"), "onClick");

    expect(onDay.mock.calls).toEqual([["2026-12-10"], ["2026-12-12"]]);
  });

  it("Given the business day is 2026-12-15 in America/Chicago and the browser's day is 2026-12-16, when the owner presses Today, then 2026-12-15 is asked", () => {
    const onDay = vi.fn();
    const tree = treeOf({
      onDay,
      calendar: calendar([], "2026-12-11"),
      now: new Date("2026-12-16T03:00:00Z"),
    });

    fire(buttonNamed(tree, "Today"), "onClick");

    expect(onDay).toHaveBeenCalledWith("2026-12-15");
  });
});

describe("calendar page states", () => {
  it("Given the calendar is loading with nothing held, when the page shows, then the loading state shows", () => {
    const html = page({ calendar: undefined, state: "loading" });

    expect(html).toContain('role="status"');
    expect(wordsOn(html)).toContain("Loading…");
    // The legend stays, so look for the columns themselves.
    expect(html).not.toContain("data-column");
  });

  it('Given the calendar failed to load (Day or Week), when the page shows, then the toolbar stays and "Couldn\'t load the calendar" shows with "Check your connection and try again. Your jobs are safe." and Try again, and Try again asks again', () => {
    const onRetry = vi.fn();
    const dayView = { calendar: undefined, state: "error" as const, onRetry };
    const weekView = { ...dayView, view: "week" as const, day: "2025-12-11" };

    const dayWords = wordsOn(page(dayView));
    const weekWords = wordsOn(page(weekView));
    fire(buttonNamed(treeOf(dayView), "Try again"), "onClick");
    fire(buttonNamed(treeOf(weekView), "Try again"), "onClick");

    for (const words of [dayWords, weekWords]) {
      expect(words).toContain("Couldn't load the calendar");
      expect(words).toContain("Check your connection and try again. Your jobs are safe.");
      expect(words).toContain("Try again");
      expect(words).toContain("Today");
    }
    expect(dayWords).toContain("Friday, Dec 11");
    expect(weekWords).toContain("Dec 8 – 14");
    expect(onRetry).toHaveBeenCalledTimes(2);
  });

  it("Given the load error, when the owner presses an arrow, then the next day (or week) is asked", () => {
    const onDay = vi.fn();
    const dayView = { calendar: undefined, state: "error" as const, onDay };
    const weekView = { ...dayView, view: "week" as const, day: "2025-12-11" };

    fire(buttonNamed(treeOf(dayView), "Next day"), "onClick");
    fire(buttonNamed(treeOf(weekView), "Next week"), "onClick");

    expect(onDay.mock.calls[0]).toEqual(["2026-12-12"]);
    expect(weekStart(onDay.mock.calls[1]?.[0])).toBe("2025-12-15");
  });

  it("Given a day was held, when the browser is offline or the API answers `service_unavailable`, then the offline banner shows above the held day", () => {
    const words = wordsOn(page({ state: "offline" }));

    expect(words.indexOf("You're offline")).toBeGreaterThan(-1);
    expect(words.lastIndexOf("Needs a tech")).toBeGreaterThan(words.indexOf("You're offline"));
  });

  it('Given a day was held, when a reload fails with another code while online, then a "Couldn\'t refresh" banner shows above the held day', () => {
    const words = wordsOn(page({ state: "stale" }));

    expect(words.indexOf("Couldn't refresh")).toBeGreaterThan(-1);
    expect(words.lastIndexOf("Needs a tech")).toBeGreaterThan(words.indexOf("Couldn't refresh"));
    expect(words).not.toContain("You're offline");
  });

  it('Given no job on the asked day, when the page shows, then "No jobs scheduled for Thursday" shows with its body and no Create job button', () => {
    // 2026-12-10 is a Thursday.
    const words = wordsOn(page({ calendar: calendar([], "2026-12-10"), state: "empty" }));

    const title = words.indexOf("No jobs scheduled for Thursday");

    expect(title).toBeGreaterThan(-1);
    expect(words[title + 1]).toBeTruthy();
    expect(words.join(" ")).not.toContain("Create job");
  });
});

describe("calendar page permissions", () => {
  it("Given the calendar answers 403 or 404 after a day was held, when the page shows, then the held day no longer shows and the error state shows", () => {
    const words = wordsOn(page({ state: "error" }));

    expect(words).toContain("Couldn't load the calendar");
    expect(words).not.toContain("Car lockout");
  });

  it('Given a person with no business giving `job.view_all`, when the page shows, then "No access to the calendar" shows and nothing is asked', () => {
    const words = wordsOn(page({ calendar: undefined, state: "no_access" }));

    expect(words).toContain("No access to the calendar");
    // Nothing to press that asks: no Try again, arrows, Today or Day / Week switch.
    for (const asks of ["Try again", "Today", "Day", "Week", "Previous day", "Next day"]) {
      expect(words).not.toContain(asks);
    }
  });
});

// Week tests pin the design's 2025 dates: Monday 2025-12-08 to Sunday 2025-12-14 (in 2026 those
// days fall on other weekdays). 14:40 in Chicago on Thursday 2025-12-11.
const MIKE = "0193b6a0-7c00-7000-8000-0000000000a3";
const WEEK_NOW = new Date("2025-12-11T20:40:00Z");

const week = (jobs: CalendarJob[], from = "2025-12-08"): Calendar => ({
  timeZone: "America/Chicago",
  from,
  days: 7,
  techs: [
    { id: DANI, name: "Dani" },
    { id: MIKE, name: "Mike" },
  ],
  jobs,
});

const weekProps = (overrides: Partial<PanelProps> = {}): Partial<PanelProps> => ({
  view: "week",
  day: "2025-12-11",
  calendar: week([job({ start: "2025-12-08T16:00:00.000Z" })]),
  now: WEEK_NOW,
  ...overrides,
});
const weekPage = (overrides: Partial<PanelProps> = {}) => page(weekProps(overrides));
const weekTree = (overrides: Partial<PanelProps> = {}) => treeOf(weekProps(overrides));

const dayColumn = (tree: HostElement[], day: string) =>
  allOf(tree).find((element) => element.props["data-day"] === day);
const nowIn = (element: HostElement | undefined) =>
  element ? allOf([element]).some((child) => child.props["data-now-minute"] !== undefined) : false;
const WEEK = [
  "2025-12-08",
  "2025-12-09",
  "2025-12-10",
  "2025-12-11",
  "2025-12-12",
  "2025-12-13",
  "2025-12-14",
];

describe("calendar page week view and switch", () => {
  it("Given the page opens, when it shows, then the Day view shows with Day pressed in the switch", () => {
    const tree = treeOf();

    expect(buttonNamed(tree, "Day")?.props["aria-pressed"]).toBe(true);
    expect(buttonNamed(tree, "Week")?.props["aria-pressed"]).toBe(false);
    expect(column(tree, "Dani")).toBeDefined();
  });

  it("Given the Day view, when the owner presses Week or Day, then the view is asked", () => {
    const onView = vi.fn();

    fire(buttonNamed(treeOf({ onView }), "Week"), "onClick");
    fire(buttonNamed(weekTree({ onView }), "Day"), "onClick");

    expect(onView.mock.calls).toEqual([["week"], ["day"]]);
  });

  it('Given a week calendar from 2025-12-08, when the toolbar shows, then it reads "Dec 8 – 14"; given 2025-12-29, then "Dec 29 – Jan 4"', () => {
    const december = wordsOn(weekPage());
    const across = wordsOn(weekPage({ calendar: week([], "2025-12-29"), day: "2025-12-29" }));

    expect(december).toContain("Dec 8 – 14");
    expect(across).toContain("Dec 29 – Jan 4");
  });

  it("Given the Week view of 2025-12-08, when the owner presses the back or ahead arrow, then the week from 2025-12-01 or 2025-12-15 is asked", () => {
    const onDay = vi.fn();
    const tree = weekTree({ onDay });

    fire(buttonNamed(tree, "Previous week"), "onClick");
    fire(buttonNamed(tree, "Next week"), "onClick");

    expect(onDay.mock.calls.map(([day]) => weekStart(day))).toEqual(["2025-12-01", "2025-12-15"]);
  });

  it("Given the business day is 2026-12-17 in America/Chicago, when the owner presses Today in the Week view, then the week from 2026-12-14 is asked", () => {
    const onDay = vi.fn();
    const tree = weekTree({ onDay, now: new Date("2026-12-17T18:00:00Z") });

    fire(buttonNamed(tree, "Today"), "onClick");

    expect(onDay).toHaveBeenCalledTimes(1);
    expect(weekStart(onDay.mock.calls[0]?.[0])).toBe("2026-12-14");
  });
});

describe("calendar page week grid", () => {
  it("Given a week calendar from 2025-12-08, when the grid shows, then seven day heads read MON 8 to SUN 14 in that order", () => {
    const words = wordsOn(weekPage()).join(" ");

    const at = ["MON 8", "TUE 9", "WED 10", "THU 11", "FRI 12", "SAT 13", "SUN 14"].map((head) =>
      words.indexOf(head),
    );

    expect(at.every((index) => index > -1)).toBe(true);
    expect(at).toEqual([...at].sort((a, b) => a - b));
    expect(WEEK.every((day) => dayColumn(weekTree(), day) !== undefined)).toBe(true);
  });

  it("Given business today is 2025-12-11, when the week of 2025-12-08 shows, then the THU 11 head is marked today and no other", () => {
    const marked = allOf(weekTree()).filter((element) => element.props["aria-current"] === "date");

    expect(marked).toHaveLength(1);
    expect(textOf(marked[0]?.props.children as never).replace(/\s+/g, " ")).toMatch(/THU ?11/);
  });

  it('Given a job accepted by Mike starting 2025-12-08 09:30 business time for 60 minutes, when the grid shows, then its block is in the MON column from 9:30 to 10:30 and reads the job type and "Mike · 9:30"', () => {
    const mikes = job({ techId: MIKE, start: "2025-12-08T15:30:00.000Z" });
    const view = { calendar: week([mikes]) };

    const [block] = blocksIn(dayColumn(weekTree(view), "2025-12-08"));
    const words = wordsOn(weekPage(view));

    expect(block?.props["data-start-minute"]).toBe(570);
    expect(block?.props["data-minutes"]).toBe(60);
    expect(words).toContain("Car lockout");
    expect(words).toContain("Mike · 9:30");
  });

  it('Given a job not taken yet at 15:00, when its block shows, then it reads "Needs a tech · 3:00" with that look', () => {
    const open = job({ status: "offered", techId: null, start: "2025-12-09T21:00:00.000Z" });
    const view = { calendar: week([open]) };

    const [block] = blocksIn(dayColumn(weekTree(view), "2025-12-09"));

    expect(wordsOn(weekPage(view))).toContain("Needs a tech · 3:00");
    expect(block?.props["data-look"]).toBe("needs_tech");
  });

  it("Given a job starting 2025-12-11 23:30 in America/Chicago (05:30 UTC next day), when the week shows, then it is in the THU column, not FRI", () => {
    const late = job({ start: "2025-12-12T05:30:00.000Z" });
    const tree = weekTree({ calendar: week([late]) });

    expect(blocksIn(dayColumn(tree, "2025-12-11"))).toHaveLength(1);
    expect(blocksIn(dayColumn(tree, "2025-12-12"))).toHaveLength(0);
  });

  it("Given two jobs on one day that overlap in time, when the grid shows, then they sit side by side; jobs on different days never share lanes", () => {
    const tuesday = [
      job({ start: "2025-12-09T16:00:00.000Z" }),
      job({ techId: MIKE, start: "2025-12-09T16:30:00.000Z" }),
    ];
    const wednesday = job({ start: "2025-12-10T16:00:00.000Z" });
    const tree = weekTree({ calendar: week([...tuesday, wednesday]) });

    const widths = blocksIn(dayColumn(tree, "2025-12-09")).map((block) =>
      String((block.props.style as { inlineSize?: unknown } | undefined)?.inlineSize),
    );
    const [alone] = blocksIn(dayColumn(tree, "2025-12-10"));

    expect(widths).toHaveLength(2);
    expect(widths.every((width) => width.includes("50%"))).toBe(true);
    expect(
      String((alone?.props.style as { inlineSize?: unknown } | undefined)?.inlineSize),
    ).toContain("100%");
  });

  it("Given no job of the week before 8 AM or after 8 PM, when the grid shows, then the hours run 8 AM to 8 PM; given one job on Wednesday 6:30 to 7:30 AM, then they start at 6 AM", () => {
    const early = job({ start: "2025-12-10T12:30:00.000Z" });

    const normal = wordsOn(weekPage());
    const withEarly = wordsOn(weekPage({ calendar: week([job(), early]) }));

    expect(normal).toContain("8 AM");
    expect(normal).toContain("8 PM");
    expect(normal).not.toContain("7 AM");
    expect(normal).toContain("MON");
    expect(withEarly).toContain("6 AM");
  });

  it("Given an urgent job, when its week block shows, then it is marked urgent", () => {
    const urgent = wordsOn(
      weekPage({ calendar: week([job({ urgent: true, start: "2025-12-08T16:00:00.000Z" })]) }),
    );
    const calm = wordsOn(weekPage());

    expect(urgent).toContain("Urgent");
    expect(urgent).toContain("MON");
    expect(calm).not.toContain("Urgent");
  });
});

describe("calendar page week now line", () => {
  it("Given the shown week holds today in the business time zone, when the page draws at 14:40 there, then a now line shows in today's column only, with 2:40 on the rail; in another week there is none", () => {
    const tree = weekTree();
    const other = weekPage({ calendar: week([], "2025-12-15"), day: "2025-12-15" });

    const withNow = WEEK.filter((day) => nowIn(dayColumn(tree, day)));
    const words = wordsOn(weekPage());

    expect(withNow).toEqual(["2025-12-11"]);
    expect(words.some((word) => word.startsWith("2:40"))).toBe(true);
    expect(other).toContain("MON");
    expect(other).not.toContain("data-now-minute");
    expect(wordsOn(other).some((word) => word.startsWith("2:40"))).toBe(false);
  });
});

describe("calendar page week filter", () => {
  const jobs = () => [
    job({
      techId: MIKE,
      jobType: { name: "Rekey", icon: "key" },
      start: "2025-12-08T16:00:00.000Z",
    }),
    job({
      techId: DANI,
      jobType: { name: "Car lockout", icon: "car" },
      start: "2025-12-09T16:00:00.000Z",
    }),
    job({
      status: "offered",
      techId: null,
      jobType: { name: "Safe opening", icon: "lock" },
      start: "2025-12-10T16:00:00.000Z",
    }),
  ];

  it("Given a week with jobs of Mike, Dani and one not taken, when the filter is All techs, then all three show", () => {
    const html = weekPage({ calendar: week(jobs()) });

    const words = wordsOn(html);

    expect(html).toContain("<select");
    expect(words).toContain("All techs");
    expect(words).toEqual(expect.arrayContaining(["Rekey", "Car lockout", "Safe opening"]));
  });

  it('Given a removed tech, when the filter shows, then their option says "Removed person"', () => {
    const html = weekPage({ calendar: { ...week([]), techs: [{ id: DANI, name: "" }] } });

    expect(html).toMatch(/<option[^>]*>Removed person<\/option>/);
  });

  it("Given the owner picks Dani in the filter, when the grid shows, then only Dani's jobs show", () => {
    const onTech = vi.fn();
    const select = allOf(weekTree({ calendar: week(jobs()), onTech })).find(
      (element) => element.type === "select",
    );

    fire(select, "onChange", { target: { value: DANI }, currentTarget: { value: DANI } });
    const words = wordsOn(weekPage({ calendar: week(jobs()), techId: DANI }));

    expect(onTech).toHaveBeenCalledWith(DANI);
    expect(words).toContain("Car lockout");
    expect(words).not.toContain("Rekey");
    expect(words).not.toContain("Safe opening");
  });

  it("Given the Day view, when the toolbar shows, then there is no tech filter", () => {
    const html = page();

    expect(html).not.toContain("<select");
    expect(wordsOn(html)).not.toContain("All techs");
  });
});

describe("calendar page open a day", () => {
  it("Given the Week view of 2025-12-08, when the owner clicks the WED 10 head, then the Day view of 2025-12-10 is asked", () => {
    const onDay = vi.fn();
    const onView = vi.fn();
    const head = allOf(weekTree({ onDay, onView })).find(
      (element) =>
        element.type === "button" &&
        /WED ?10/.test(textOf(element.props.children as never).replace(/\s+/g, " ")),
    );

    fire(head, "onClick");

    expect(onDay).toHaveBeenLastCalledWith("2025-12-10");
    expect(onView).toHaveBeenLastCalledWith("day");
  });
});

describe("calendar page week states", () => {
  it('Given a week with no job, when the page shows, then the grid and toolbar stay and "No jobs this week" shows with "Jobs you create or schedule for Dec 22 – 28 show up here." and Go to this week', () => {
    const words = wordsOn(
      weekPage({ calendar: week([], "2025-12-22"), day: "2025-12-22", state: "empty" }),
    );

    expect(words).toContain("No jobs this week");
    expect(words).toContain("Jobs you create or schedule for Dec 22 – 28 show up here.");
    expect(words).toContain("Go to this week");
    expect(words).toContain("Dec 22 – 28");
    expect(words.join(" ")).toContain("MON 22");
  });

  it('Given the Dani filter and a week with jobs of Mike only, when the page shows, then "No jobs this week" shows', () => {
    const mikes = job({ techId: MIKE, start: "2025-12-08T16:00:00.000Z" });

    const words = wordsOn(weekPage({ calendar: week([mikes]), techId: DANI }));

    expect(words).toContain("No jobs this week");
  });

  it("Given the empty week card, when the owner presses Go to this week, then the week of business today is asked", () => {
    const onDay = vi.fn();
    const tree = weekTree({
      calendar: week([], "2025-12-22"),
      day: "2025-12-22",
      state: "empty",
      onDay,
    });

    fire(buttonNamed(tree, "Go to this week"), "onClick");

    expect(weekStart(onDay.mock.calls[0]?.[0])).toBe("2025-12-08");
  });

  it('Given a week was held, when the browser is offline or a reload fails, then the offline or "Couldn\'t refresh" banner shows above the held week (as the Day view)', () => {
    const offline = wordsOn(weekPage({ state: "offline" }));
    const stale = wordsOn(weekPage({ state: "stale" }));

    expect(offline.indexOf("You're offline")).toBeGreaterThan(-1);
    expect(offline.indexOf("MON")).toBeGreaterThan(offline.indexOf("You're offline"));
    expect(stale.indexOf("Couldn't refresh")).toBeGreaterThan(-1);
    expect(stale.indexOf("MON")).toBeGreaterThan(stale.indexOf("Couldn't refresh"));
  });

  it("Given the Week view is loading with nothing held, when the page shows, then the loading state shows", () => {
    const html = weekPage({ calendar: undefined, state: "loading" });

    expect(wordsOn(html)).toContain("Loading…");
    expect(wordsOn(html)).not.toContain("MON");
  });

  it("Given the week calendar answers 403 or 404 after a week was held, when the page shows, then the held week no longer shows and the error state shows", () => {
    const words = wordsOn(weekPage({ state: "error" }));

    expect(words).toContain("Couldn't load the calendar");
    expect(words).not.toContain("Car lockout");
    expect(words).not.toContain("MON");
  });

  it('Given a person with no business giving `job.view_all`, when the page shows, then "No access to the calendar" shows and nothing is asked', () => {
    const words = wordsOn(weekPage({ calendar: undefined, state: "no_access" }));

    expect(words).toContain("No access to the calendar");
    // Nothing to press that asks: no Try again, arrows, Today, switch or tech filter.
    for (const asks of ["Try again", "Today", "Day", "Week", "Previous week", "Next week"]) {
      expect(words).not.toContain(asks);
    }
    expect(words).not.toContain("All techs");
  });

  it("Given the week calendar answers 403 or 404, when the toolbar shows, then the tech filter is hidden (no held tech names)", () => {
    const words = wordsOn(weekPage({ state: "error" }));

    expect(words).toContain("Couldn't load the calendar");
    expect(words).not.toContain("All techs");
    expect(words).not.toContain("Dani");
    expect(words).not.toContain("Mike");
  });
});
