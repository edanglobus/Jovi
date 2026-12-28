// The web Calendar (B504) in happy-dom: the fake API of `jobs-page.fake.tsx` with the jobs of
// design/v4/calendar-customers, at 2:10 PM on Tuesday 2026-12-22 in Chicago. Never shipped.
// Assumed markup: the Day / Week switch is radios (`Segmented`). Day: a column is `data-column="<name>"`
// with its head in `data-head`. Week: a row is `data-row="<name>"` with its head in `data-head`, and a
// cell per day is `data-day="<yyyy-mm-dd>"`. A job is `data-job="<id>"` in both; its first button opens
// it. In Day it also has `data-start-minute`, `data-minutes`, `data-lane="<lane>/<lanes>"` and its first
// line in `data-first-line`. The now line is `data-now-minute`.
import type { Board, Calendar, CalendarJob, JobsTableRow, TodayTech } from "@jovi/shared";
import type { ReactElement } from "react";
import {
  api,
  auth,
  CARLOS,
  canceledJob,
  DANI,
  detailsOf,
  doneJob,
  failed,
  host,
  kevin,
  linda,
  MIKE,
  OWNER,
  ok,
  openFresh,
  page,
  press,
  job as row,
  sentTo,
  setUp,
  sharePreview,
  view,
  words,
} from "./jobs-page.fake";
import { CHICAGO } from "./jobs-table.fake";

const DAY_MS = 86_400_000;
/** Midnight in Chicago in winter. */
const midnight = (day: string) => Date.parse(`${day}T06:00:00Z`);

/** A job of the calendar and the row the Jobs table has for it. */
type Held = { row: JobsTableRow; minutes: number; offeredTo: number };

const hold = (one: JobsTableRow, minutes: number, offeredTo = 0): Held => ({
  row: one,
  minutes,
  offeredTo,
});

/** The five jobs of web-calendar-day.png. */
export const designDay = () => ({
  kevin: hold(kevin(), 90),
  sarah: hold(
    doneJob({
      customerName: "Sarah Miller",
      jobType: { name: "Lockout", icon: "lock" },
      address: "12 Oak St",
      techId: DANI,
      techName: "Dani Reyes",
      start: "2026-12-22T16:30:00.000Z",
    }),
    60,
  ),
  omar: hold(row(), 90),
  james: hold(doneJob(), 100),
  linda: hold(linda(), 165),
});

/** Any job, changed: Omar's when nothing is given (Dani, 5:15 PM, accepted, 90 minutes). */
export const jobOf = (parts: Partial<JobsTableRow> = {}, minutes = 90, offeredTo = 0) =>
  hold(row(parts), minutes, offeredTo);
export const noTech = (parts: Partial<JobsTableRow> = {}, minutes = 90, offeredTo = 0) =>
  hold(kevin(parts), minutes, offeredTo);
/** Tom's: Mike's, canceled, Monday at 11:00 AM. */
export const canceled = (parts: Partial<JobsTableRow> = {}) => hold(canceledJob(parts), 60);

const calendarJob = ({ row: one, minutes, offeredTo }: Held): CalendarJob => ({
  id: one.id,
  number: one.number,
  status: one.status,
  urgent: one.urgent,
  techId: one.techId,
  jobType: one.jobType,
  address: one.address ?? "",
  start: one.start,
  minutes,
  quotedPriceCents: one.quotedPriceCents,
  offeredTo,
  customerName: one.customerName,
  lateSince: one.lateSince,
  techPhone: one.techPhone,
});

export const TECHS = [
  { id: DANI, name: "Dani Reyes" },
  { id: MIKE, name: "Mike Tan" },
  { id: CARLOS, name: "Carlos Mendez" },
];

/** What the API holds; a test changes it before or between presses. */
export const world = { jobs: [] as Held[], techs: [] as TodayTech[] };

export const todayTech = (id: string, parts: Partial<TodayTech> = {}): TodayTech => ({
  id,
  name: TECHS.find((one) => one.id === id)?.name ?? null,
  phone: null,
  available: true,
  now: null,
  freeUntil: null,
  ...parts,
});

/** The tech is on this job now. */
export const onJob = ({ row: one, offeredTo }: Held): TodayTech["now"] => ({
  start: one.start,
  job: {
    id: one.id,
    number: one.number,
    customerName: one.customerName,
    status: one.status,
    urgent: one.urgent,
    scheduledAt: one.start,
    jobType: one.jobType,
    techId: one.techId,
    techName: one.techName,
    since: one.start,
    offeredTo,
    amountCents: null,
  },
});

type Query = { businessId: string; from: string; days: number; includeCanceled?: string };
type Input = Record<string, Record<string, unknown>>;

/** The jobs that start in the asked days; canceled ones only when asked for. */
export function calendarAnswer({ query }: Input) {
  const { from, days, includeCanceled } = query as Query;
  const start = midnight(from);
  const value: Calendar = {
    timeZone: CHICAGO,
    from,
    days,
    techs: TECHS,
    jobs: world.jobs
      .map(calendarJob)
      .filter((one) => includeCanceled === "true" || one.status !== "canceled")
      .filter(({ start: at }) => {
        const time = Date.parse(at);
        return time >= start && time < start + days * DAY_MS;
      })
      .sort((a, b) => a.start.localeCompare(b.start)),
  };
  return ok(value);
}

export const boardAnswer = () => {
  const value: Board = {
    timeZone: CHICAGO,
    day: "2026-12-22",
    openNow: [],
    today: [],
    closed: [],
    revenueCents: 0,
    needsYou: [],
    needsYouCount: 0,
    unpaid: null,
    comingUp: { jobs: [], count: 0 },
    techs: world.techs,
    totals: {
      jobs: 0,
      done: 0,
      inProgress: 0,
      bookedCents: 0,
      techsOweCents: null,
      leftCents: null,
    },
    settleUpOn: "2026-12-25",
  };
  return ok(value);
};

/** The Jobs table's rows of these times, or of this job number. */
export const tableAnswer = (body: Record<string, unknown>) => {
  const { from, to, q } = body as { from?: string; to?: string; q?: string };
  return page(
    world.jobs
      .map((one) => one.row)
      .filter(({ start, number }) => {
        const at = Date.parse(start);
        return (
          (!q || q === `#${number}`) &&
          (!from || at >= Date.parse(from)) &&
          (!to || at < Date.parse(to))
        );
      }),
  );
};

/** Call in `beforeEach`, after which `tearDown` of the jobs fake cleans up. Returns the day's jobs. */
export function setUpCalendar() {
  setUp();
  const day = designDay();
  world.jobs = Object.values(day);
  world.techs = [
    todayTech(CARLOS, { now: onJob(day.linda) }),
    todayTech(DANI, { freeUntil: day.omar.row.start }),
    todayTech(MIKE),
  ];
  auth.businesses = { ...auth.businesses };
  for (const id of Object.keys(auth.businesses)) auth.businesses[id] = [...OWNER, "job.create"];
  api.table = tableAnswer;
  api.answers = {
    getCalendar: calendarAnswer,
    getBoard: boardAnswer,
    getJobDetail: (input) => detailsOf(world.jobs.map((one) => one.row))(input),
    previewJobPercent: sharePreview,
    listEstimates: () => failed("not_found"),
    listTimeOff: () => ok({ timeOff: [] }),
  };
  return day;
}

/** Opens the page with these jobs, else the design's. */
export async function openCalendar(node: ReactElement, jobs?: Held[]) {
  if (jobs) world.jobs = jobs;
  await openFresh(node);
}
export const showWeek = () => press(view("Week"));

/** The query of every calendar read, in order. */
export const calendarAsks = () => sentTo("getCalendar").map(({ input }) => input.query as Query);
export const lastCalendarAsk = () => calendarAsks().at(-1);

export const find = (selector: string) => host.querySelector<HTMLElement>(selector);
export const column = (name: string) => find(`[data-column="${name}"]`);
export const columns = () =>
  [...host.querySelectorAll("[data-column]")].map((one) => one.getAttribute("data-column"));
export const weekRow = (name: string) => find(`[data-row="${name}"]`);
export const weekRows = () =>
  [...host.querySelectorAll("[data-row]")].map((one) => one.getAttribute("data-row"));
/** The words of a Day column's or a Week row's head. */
export const headOf = (name: string) =>
  words((column(name) ?? weekRow(name))?.querySelector("[data-head]"));

/** A job's block (Day) or card (Week). */
export function block({ row: one }: Held): HTMLElement {
  const found = find(`[data-job="${one.id}"]`);
  if (!found) throw new Error(`No block of ${one.customerName ?? one.jobType.name}`);
  return found;
}
/** Presses the job itself, which opens it. */
export const openJob = (one: Held) => press(block(one).querySelector("button"));
/** A button of a block by the start of its words or its name. */
export const blockButton = (one: Held, start: string) =>
  [...block(one).querySelectorAll<HTMLElement>("button, a")].find(
    (button) =>
      words(button).startsWith(start) || button.getAttribute("aria-label")?.startsWith(start),
  );
/** Off for a press, but it may keep the focus. */
export const isOff = (button: HTMLElement | undefined) =>
  button?.hasAttribute("disabled") === true || button?.getAttribute("aria-disabled") === "true";
