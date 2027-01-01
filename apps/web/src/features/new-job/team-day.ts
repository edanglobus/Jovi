// The team's day beside New job (B908, design/v4/servlex-look/2-web-uses-its-width.webp), as plain data: each
// person's jobs, the first time they are free for this job, and where it lands. The API decides who may get it.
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
import { shortTime, timeLabel, timeText } from "../ui";
import { chipText } from "./form";
import { NOW_PART } from "./when-choices";
import type { TechRow } from "./who";

/** Where a free time is looked for on a day ahead. */
const FIRST_HOUR = 8;
/** What is right before the picked time stays in view. */
const HOURS_BEFORE = 1;
/** With no job type yet. */
export const USUAL_MINUTES = 60;
const QUARTER = 15;
/** "3 done" is one line. */
const DONE_MINUTES = 30;

export interface TeamDayView {
  calendar: Calendar;
  now: Date;
  /** Every tech but the caller, in the board's order. */
  others: readonly TodayTech[];
  /** As the list says them: picked, off or busy. */
  rows: readonly TechRow[];
  /** On a job this minute, by the board. A later time picked by a spot doesn't change it. */
  busyNow: readonly string[];
  /** The caller, when they may take the job; null: no column. */
  me: { id: string; name: string | null; isPicked: boolean } | null;
  /** From here on a free time is looked for: what When says, not what a spot changed. */
  asked: WhenPart;
  /** What the job has now. */
  part: WhenPart;
  minutes: number;
  /** "Grace", or null while nobody is picked. */
  customer: string | null;
}

export interface TeamDayActions {
  onName: (id: string) => void;
  onSpot: (id: string, part: WhenPart) => void;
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

const nextQuarter = (minute: number) => (Math.floor(minute / QUARTER) + 1) * QUARTER;

/** Where a free time is looked for: the time asked for, else the first one of the day that is ahead. */
function askedMinute(view: TeamDayView): number {
  const { calendar, asked, now } = view;
  const minute = nowLine(now, calendar.from, calendar.timeZone);
  return minuteOf(view, asked) ?? (minute === null ? FIRST_HOUR * 60 : nextQuarter(minute));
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

/** The first time they can go; null: none left that day. */
function spotOf(view: TeamDayView, id: string) {
  const { calendar, asked, minutes, now, busyNow } = view;
  const { from: day, timeZone } = calendar;
  const from = askedMinute(view);
  const person = { jobs: calendar.jobs.filter((job) => job.techId === id), day, timeZone, now };
  const isNow = asked.when === "now" && minuteOf(view, asked) !== null;
  let minute = firstFreeMinute(person, from, minutes);
  // The board knows what the day doesn't show, as a job from yesterday.
  if (isNow && minute === from && busyNow.includes(id))
    minute = firstFreeMinute(person, nextQuarter(from), minutes);
  if (minute === null) return null;
  if (isNow && minute === from) return { minute, part: NOW_PART, isNow };
  // To the second as it was asked.
  const at = minute === minuteOf(view, asked) ? asked.scheduledAt : null;
  return {
    minute,
    part: {
      when: "scheduled" as const,
      scheduledAt: at ?? businessTimeToUtc(day, minute, timeZone).toISOString(),
    },
    isNow: false,
  };
}

type Person = {
  id: string;
  name: string;
  fullName: string;
  isPicked: boolean;
  /** Undefined: the caller, whose own "off" is their choice. */
  row?: TechRow | undefined;
};

function columnOf(view: TeamDayView, person: Person, actions: TeamDayActions): TeamHoursColumn {
  const { id, name, fullName, isPicked, row } = person;
  const { part } = view;
  const lengthFrom = (minute: number) => Math.min(view.minutes, MINUTES_PER_DAY - minute);
  const isOff = row?.state === "off";
  const spot = isOff ? null : spotOf(view, id);
  const lands = isPicked ? minuteOf(view, part) : null;
  // The job is there already.
  const isSpotTaken = lands !== null && spot?.minute === lands;
  const time = spot && timeLabel(spot.minute);
  return {
    id,
    name,
    fullName,
    isPicked,
    onName: () => actions.onName(id),
    ...(isOff && row?.line && { line: row.line }),
    jobs: jobsOf(view, id),
    ...(spot &&
      time &&
      !isSpotTaken && {
        spot: {
          startMinute: spot.minute,
          minutes: lengthFrom(spot.minute),
          words: spot.isNow
            ? t("newJob.spot.now")
            : t("newJob.spot.at", { time: shortTime(spot.minute) }),
          label: spot.isNow
            ? t("newJob.spot.nowName", { name })
            : t("newJob.spot.atName", { name, time }),
          onPress: () => actions.onSpot(id, spot.part),
        },
      }),
    ...(lands !== null && {
      picked: {
        startMinute: lands,
        minutes: lengthFrom(lands),
        words: view.customer ?? t("newJob.spot.new"),
        line: t("newJob.spot.picked", {
          time: part.when === "now" ? t("newJob.when.now") : shortTime(lands),
          length: chipText(view.minutes),
        }),
      },
    }),
  };
}

/** Each tech, then the caller as "You". */
export function teamColumns(view: TeamDayView, actions: TeamDayActions): TeamHoursColumn[] {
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
  return [...columns, columnOf(view, you, actions)];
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
