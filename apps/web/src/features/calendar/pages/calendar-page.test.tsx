// Spec: agent-os/specs/2026-12-14-2350-web-calendar. Design: design/web/dispatch-board (Day by
// technician) and design/web/02-dispatch-board-owner-and-dispatcher (Loading, Error, Empty,
// Offline). CalendarPanel is the page without hooks: data and state come in as props.
// Assumed markup: a column is `data-column="<name>"`; a block inside it carries `data-job` (id),
// `data-start-minute`, `data-minutes`, `data-look`.
import type { Calendar, CalendarJob } from "@jovi/shared";
import type { ComponentProps } from "react";
import { renderToString } from "react-dom/server";
import { describe, expect, it, vi } from "vitest";
import {
  allOf,
  buttonNamed,
  expand,
  fire,
  type HostElement,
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
  onDay: () => undefined,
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
  it("Given a calendar with techs Carlos and Dani and no jobs, when the page shows, then the columns read Unassigned, Carlos, Dani in that order", () => {
    const words = wordsOn(page({ calendar: calendar([]) }));

    const at = ["Unassigned", "Carlos", "Dani"].map((name) => words.indexOf(name));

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

  it("Given a job not taken yet (new or offered), when the page shows, then it is in the Unassigned column with the Offered look", () => {
    const tree = treeOf({ calendar: calendar([job({ status: "offered", techId: null })]) });

    const [block] = blocksIn(column(tree, "Unassigned"));

    expect(block?.props["data-look"]).toBe("offered");
  });

  it("Given jobs accepted, on the way, arrived and done, when their blocks show, then they have the Scheduled, On the way, In progress and Closed looks, and the legend lists the five looks", () => {
    const jobs = (["accepted", "on_the_way", "arrived", "done"] as const).map((status, i) =>
      job({ status, start: `2026-12-11T${String(14 + i * 2)}:00:00.000Z` }),
    );

    const tree = treeOf({ calendar: calendar(jobs) });
    const words = wordsOn(page({ calendar: calendar(jobs) }));

    expect(blocksIn(column(tree, "Dani")).map((block) => block.props["data-look"])).toEqual([
      "scheduled",
      "on_the_way",
      "in_progress",
      "closed",
    ]);
    for (const look of ["Offered", "Scheduled", "On the way", "In progress", "Closed"]) {
      expect(words).toContain(look);
    }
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
    expect(wordsOn(html)).not.toContain("Unassigned");
  });

  it('Given the calendar failed to load, when the page shows, then "Calendar couldn\'t load" shows with Try again, and Try again asks again', () => {
    const onRetry = vi.fn();
    const view = { calendar: undefined, state: "error" as const, onRetry };

    const words = wordsOn(page(view));
    fire(buttonNamed(treeOf(view), "Try again"), "onClick");

    expect(words).toContain("Calendar couldn't load");
    expect(onRetry).toHaveBeenCalledTimes(1);
  });

  it("Given a day was held, when the browser is offline or the API answers `service_unavailable`, then the offline banner shows above the held day", () => {
    const words = wordsOn(page({ state: "offline" }));

    expect(words.indexOf("You're offline")).toBeGreaterThan(-1);
    expect(words.indexOf("Unassigned")).toBeGreaterThan(words.indexOf("You're offline"));
  });

  it('Given a day was held, when a reload fails with another code while online, then a "Couldn\'t refresh" banner shows above the held day', () => {
    const words = wordsOn(page({ state: "stale" }));

    expect(words.indexOf("Couldn't refresh")).toBeGreaterThan(-1);
    expect(words.indexOf("Unassigned")).toBeGreaterThan(words.indexOf("Couldn't refresh"));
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

    expect(words).toContain("Calendar couldn't load");
    expect(words).not.toContain("Car lockout");
  });

  it('Given a person with no business giving `job.view_all`, when the page shows, then "No access to the calendar" shows and nothing is asked', () => {
    const words = wordsOn(page({ calendar: undefined, state: "no_access" }));

    expect(words).toContain("No access to the calendar");
    expect(words).not.toContain("Try again");
  });
});
