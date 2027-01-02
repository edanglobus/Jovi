// The team's day beside New job (B908, B1036, design/v4/servlex-look/new-job-and-who-goes, 4), as plain data: each
// person's jobs, if they are free at the job's time, and where it lands. The API decides who may get it.
// Spec: agent-os/specs/2026-12-28-1400-servlex-look
import {
  businessClock,
  businessTimeToUtc,
  type Calendar,
  type CalendarJob,
  dayOpensAt,
  firstFreeMinute,
  lanesOf,
  lateNote,
  MINUTES_PER_DAY,
  nowLine,
  overlapping,
  placeBlock,
  STEP_LOOK,
  type StepColor,
  shortNames,
  statusWord,
  type TodayTech,
  type WhenPart,
} from "@jovi/shared";
import type { TeamHoursColumn, TeamHoursJob } from "@jovi/ui/web";
import { personName, t } from "../../i18n";
import { timeLabel, timeText } from "../ui";
import { atTime, NOW_PART } from "./when-choices";
import type { TechRow } from "./who";

/** What is right before the picked time stays in view. */
const HOURS_BEFORE = 1;
/** With no job type yet. */
export const USUAL_MINUTES = 60;
/** "3 done" is one line. */
const DONE_MINUTES = 30;

export interface TeamDayView {
  calendar: Calendar;
  now: Date;
  /** Every tech but the caller, in the board's order. */
  others: readonly TodayTech[];
  /** As the list says them: picked, off or busy. */
  rows: readonly TechRow[];
  /** On a job this minute, by the board. */
  busyNow: readonly string[];
  /** The caller, when they may take the job; null: no column. */
  me: { id: string; name: string | null; isPicked: boolean } | null;
  /** When the job is. */
  part: WhenPart;
  minutes: number;
  /** "Grace Kim", or null with no name yet. */
  customer: string | null;
  /** Something is still missing. */
  isDraft: boolean;
}

export interface TeamDayActions {
  onName: (id: string) => void;
  /** I'll take it: the job is made and it is the caller's. */
  onTake: () => void;
  /** An empty hour of a column. */
  onTime: (id: string, part: WhenPart) => void;
}

/** The minute of the day shown; null: another day, or a time still to pick. */
function minuteOf({ calendar, now }: TeamDayView, { when, scheduledAt }: WhenPart): number | null {
  if (when !== "now" && scheduledAt === null) return null;
  const clock = businessClock(
    when === "now" || scheduledAt === null ? now : new Date(scheduledAt),
    calendar.timeZone,
  );
  return clock.day === calendar.from ? clock.minute : null;
}

function colorOf(job: CalendarJob, now: Date): StepColor {
  if (lateNote(job, now)?.kind === "late") return "late";
  const step = statusWord(job.status);
  return step === "canceled" ? "waiting" : STEP_LOOK[step].color;
}

/** Done ones at the same time are one line, as in the calendar: their names would be one letter each. */
function closeDone(done: Omit<TeamHoursJob, "lane">[]): Omit<TeamHoursJob, "lane">[] {
  const [first] = done;
  if (!first || done.length === 1) return done;
  return [
    {
      ...first,
      minutes: DONE_MINUTES,
      title: t("calendar.done", { count: done.length }),
      line: done.map(({ title }) => title).join(", "),
    },
  ];
}

function jobsOf({ calendar, now }: TeamDayView, id: string): TeamHoursJob[] {
  const { from: day, timeZone } = calendar;
  const own = calendar.jobs.filter((job) => job.techId === id && job.status !== "canceled");
  const placed = own.map((job) => ({
    id: job.id,
    ...placeBlock(job, day, timeZone),
    title: job.customerName ?? job.jobType.name,
    line: timeText(new Date(job.start), timeZone),
    color: colorOf(job, now),
    isOver: job.status === "done",
  }));
  const shown = [
    ...placed.filter(({ isOver }) => !isOver),
    ...overlapping(placed.filter(({ isOver }) => isOver)).flatMap(closeDone),
  ];
  const beside = lanesOf(shown);
  return shown.map((job) => ({ ...job, lane: beside.get(job.id) ?? { lane: 0, of: 1 } }));
}

/** A pressed time of the day shown; one that is over, or is running, is now. */
function partAt({ calendar: { from, timeZone }, now }: TeamDayView, minute: number): WhenPart {
  const passed = nowLine(now, from, timeZone);
  return passed !== null && minute <= passed
    ? NOW_PART
    : atTime(businessTimeToUtc(from, minute, timeZone).toISOString());
}

/** "Free", "Until 4:45 PM", "Next at 3:30 PM" or "Busy", for the whole job at its time. */
function freeWords(view: TeamDayView, id: string, at: number): string {
  const { calendar, minutes, now, busyNow, part } = view;
  const { from: day, timeZone } = calendar;
  const jobs = calendar.jobs.filter((job) => job.techId === id);
  const person = { jobs, day, timeZone, now };
  const until = firstFreeMinute(person, at, minutes);
  // The board knows what the day doesn't show, as a job from yesterday.
  const isBusyNow = part.when === "now" && busyNow.includes(id);
  if (until === at) return t(isBusyNow ? "newJob.page.busy" : "newJob.page.free");
  // Free when it starts, but not to its end.
  const next = jobs
    .filter(({ status }) => status !== "canceled" && status !== "done")
    .map((job) => placeBlock(job, day, timeZone).startMinute)
    .filter((start) => start > at && start < at + minutes)
    .sort((a, b) => a - b)[0];
  const isFreeFirst = !isBusyNow && firstFreeMinute(person, at, 1) === at;
  if (isFreeFirst && next !== undefined) return t("newJob.page.nextAt", { time: timeLabel(next) });
  return until === null
    ? t("newJob.page.busy")
    : t("newJob.page.until", { time: timeLabel(until) });
}

type Person = {
  id: string;
  name: string;
  fullName: string;
  isPicked: boolean;
  /** Undefined: the caller. */
  row?: TechRow | undefined;
};

function columnOf(
  view: TeamDayView,
  person: Person,
  actions: TeamDayActions | false,
): TeamHoursColumn {
  const { id, name, fullName, isPicked, row } = person;
  const { part } = view;
  const at = minuteOf(view, part);
  const box = at !== null && {
    startMinute: at,
    minutes: Math.min(view.minutes, MINUTES_PER_DAY - at),
  };
  const isOff = row?.state === "off";
  return {
    id,
    name,
    fullName,
    isPicked,
    // The caller takes it in their own column.
    ...(actions && row && { onName: () => actions.onName(id) }),
    line: isOff && row.line ? row.line : at === null ? "" : freeWords(view, id, at),
    jobs: jobsOf(view, id),
    ...(actions &&
      !isOff && { onTime: (minute: number) => actions.onTime(id, partAt(view, minute)) }),
    ...(box &&
      isPicked && {
        picked: {
          ...box,
          words: view.customer ?? t("newJob.title"),
          line: timeLabel(box.startMinute),
          isDraft: view.isDraft,
        },
      }),
    ...(actions &&
      box &&
      !row && { take: { ...box, words: t("newJob.page.me"), onPress: actions.onTake } }),
  };
}

/** The caller as "You", then each tech. */
export function teamColumns(view: TeamDayView, actions: TeamDayActions | false): TeamHoursColumn[] {
  const { others, rows, me } = view;
  const names = shortNames(others.map(({ id, name }) => ({ id, name: personName(name) })));
  const columns = others.map((tech) => {
    const fullName = personName(tech.name);
    const row = rows.find((one) => one.tech.id === tech.id);
    const person = {
      id: tech.id,
      name: names.get(tech.id) || fullName,
      fullName,
      isPicked: row?.picked ?? false,
      row,
    };
    return columnOf(view, person, actions);
  });
  if (!me) return columns;
  const you = { ...me, name: t("day.you"), fullName: me.name || t("day.you") };
  return [columnOf(view, you, actions), ...columns];
}

/** All 24 hours are there (B954); it opens a little before the time that is picked, else as any day. */
export function teamOpensAt(view: TeamDayView): number {
  const minute = view.part.when === "now" ? null : minuteOf(view, view.part);
  return minute === null
    ? dayOpensAt(view.calendar, view.now)
    : Math.max(0, Math.floor(minute / 60) - HOURS_BEFORE);
}

/** The day beside the form: of the picked time, else today. */
export const dayBeside = ({ when, scheduledAt }: WhenPart, now: Date, timeZone: string): string =>
  businessClock(when === "now" || scheduledAt === null ? now : new Date(scheduledAt), timeZone).day;
