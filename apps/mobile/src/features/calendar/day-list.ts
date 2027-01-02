// What the calendar page says: the title, the week strip, the tech chips, the day's jobs and the hours of a day
// with none. The screen draws it.
// Spec: agent-os/specs/2026-12-24-0040-phone-calendar-v4
import {
  addDays,
  type BusinessActions,
  businessClock,
  businessTimeToUtc,
  type Calendar,
  type CalendarJob,
  type DayBar,
  DEFAULT_LOCALE,
  dateTimeFormat,
  formatDate,
  formatTime,
  freeHourFrom,
  lateNote,
  minutesSince,
  nowLine,
  offDayText,
  offOn,
  shortAddress,
  shortNames,
  spanOf,
  statusWord,
  type TimeOff,
  techDay,
  weekDays,
} from "@jovi/shared";
import type { FilterChip, ListRowTone } from "@jovi/ui";
import type { Href } from "expo-router";
import { personName, t } from "../../i18n";
import { whoTakesItRoute } from "../who-takes-it";
import { EVERYONE } from "./calendar";
import type { Slot } from "./slot";

export interface DayView {
  /** Undefined until it is read. */
  week: Calendar | undefined;
  /** The business's, never the phone's. */
  timeZone: string;
  /** The day shown, `yyyy-mm-dd`. */
  day: string;
  /** The first of the seven days on the strip. */
  from: string;
  techId: string | null;
  /** The team's days off (B624); undefined while not known. */
  timeOff?: readonly TimeOff[] | undefined;
  now: Date;
  businessId: string;
  businesses: BusinessActions;
  /** Who reads it; only the new look has words for who works alone (B1017). */
  me?: string;
  /** Where a press on the job goes; null: nowhere. */
  opens: (job: CalendarJob) => Href | null;
}

export type JobEnd =
  | { kind: "tech"; name: string }
  | { kind: "assign"; label: string; name: string; route: Href };

export interface JobRow {
  kind: "job";
  id: string;
  time: string;
  /** "AM" or "PM": a lock job at 7:00 can be either. */
  half: string;
  name: string;
  /** The job type, beside the customer; null when it is the name. */
  about: string | null;
  line: string;
  tone: ListRowTone;
  /** "Arrived", under the line: what goes on now stands out. */
  status: string | null;
  look: "active" | "open" | "needsTech" | "closed";
  /** The red dot of a canceled job. */
  dot: boolean;
  end: JobEnd | null;
  opens: Href | null;
}
/** Finished jobs of today as one line: how many, and the jobs when it is open. */
export interface DoneRow {
  kind: "done";
  words: string;
  isOpen: boolean;
}
export type DayRow = JobRow | DoneRow | { kind: "now"; time: string };

export interface StripDay {
  day: string;
  weekday: string;
  date: string;
  count: string | null;
  isShown: boolean;
  isToday: boolean;
  /** Read aloud. */
  label: string;
}

export interface FreeHour {
  label: string;
  /** null: it can't be pressed. */
  slot: Slot | null;
}

/** 8 AM to 8 PM. */
const FREE_HOURS = Array.from({ length: 13 }, (_, index) => index + 8);

/** A day ahead that has jobs: Add a job starts at 9 AM. */
const FIRST_HOUR = 9;

const commas = (parts: (string | null)[]) => parts.filter((part) => part).join(", ");
const dayText = (day: string, show: Intl.DateTimeFormatOptions) =>
  dateTimeFormat(DEFAULT_LOCALE, { ...show, timeZone: "UTC" }).format(new Date(`${day}T00:00:00Z`));
const timeText = (at: string | Date, timeZone: string) =>
  formatTime(at, { locale: DEFAULT_LOCALE, timeZone });
export const monthDay = (day: string) => dayText(day, { month: "long", day: "numeric" });
export const weekdayText = (day: string) => dayText(day, { weekday: "long" });
const jobsText = (count: number) =>
  count === 0 ? t("calendar.noJobs") : t("calendar.jobs", { count });
export const hourText = (hour: number) =>
  t(hour % 24 < 12 ? "calendar.hourAm" : "calendar.hourPm", { hour: hour % 12 || 12 });
/** The API names an erased person with empty text. */
const nameOf = (name: string | undefined) => personName(name || null);

/** The picked tech; no longer in the answer: everyone. */
const pickedTech = ({ week, techId }: DayView) => week?.techs.find((tech) => tech.id === techId);

const jobsOn = (week: Calendar, day: string): CalendarJob[] =>
  weekDays(week).find((one) => one.day === day)?.jobs ?? [];

/** The day's jobs of the picked tech, or of everyone; null until the week is read. */
function shownJobs(view: DayView, day = view.day): CalendarJob[] | null {
  if (!view.week) return null;
  const tech = pickedTech(view);
  const jobs = jobsOn(view.week, day);
  return tech ? jobs.filter((job) => job.techId === tech.id) : jobs;
}

/** The picked tech is off on the day shown: until when. */
function offText(view: DayView): string | null {
  const tech = pickedTech(view);
  const off = tech ? offOn(view.timeOff ?? [], tech.id, view.day) : null;
  return off && t("calendar.offThrough", { day: offDayText(off.lastDay) });
}

export function dayTitle(view: DayView): { title: string; line: string } {
  const jobs = shownJobs(view);
  return {
    title: weekdayText(view.day),
    line: commas([monthDay(view.day), jobs && jobsText(jobs.length), offText(view)]),
  };
}

export function weekStrip(view: DayView): StripDay[] {
  const today = businessClock(view.now, view.timeZone).day;
  return Array.from({ length: 7 }, (_, index) => {
    const day = addDays(view.from, index);
    const jobs = shownJobs(view, day);
    const isToday = day === today;
    return {
      day,
      weekday: dayText(day, { weekday: "short" }),
      date: dayText(day, { day: "numeric" }),
      count: jobs && jobs.length > 0 ? String(jobs.length) : null,
      isShown: day === view.day,
      isToday,
      label: commas([
        weekdayText(day),
        monthDay(day),
        isToday ? t("calendar.today") : null,
        jobs && jobsText(jobs.length),
      ]),
    };
  });
}

/** Each tech with their own jobs of the day, whoever is picked. */
export function techChips(view: DayView): FilterChip[] {
  const picked = pickedTech(view);
  const jobs = view.week ? jobsOn(view.week, view.day) : [];
  const techs = (view.week?.techs ?? []).map((tech) => {
    const count = jobs.filter((job) => job.techId === tech.id).length;
    const name = nameOf(tech.name);
    const withCount = count === 0 ? name : t("calendar.techCount", { name, count });
    return {
      id: tech.id,
      label: offOn(view.timeOff ?? [], tech.id, view.day)
        ? t("calendar.techOff", { name: withCount })
        : withCount,
      on: tech === picked,
    };
  });
  return [{ id: EVERYONE, label: t("calendar.everyone"), on: !picked }, ...techs];
}

export interface BoardLine {
  /** Null: the jobs that need a tech, which can't be picked. */
  techId: string | null;
  name: string;
  isPicked: boolean;
  isOff: boolean;
  bars: DayBar[];
  /** Read aloud. */
  label: string;
}

export interface Board {
  hours: { text: string; at: number }[];
  now: number | null;
  lines: BoardLine[];
}

/** The day's techs as lines of hours, in place of the chips; null when there is nothing to compare. */
export function dayBoard(view: DayView): Board | null {
  const { day, now, week } = view;
  const board = week ? techDay(week, day, now) : null;
  if (!week || !board) return null;
  const picked = pickedTech(view);
  const names = shortNames(week.techs);
  return {
    hours: board.hours.map(({ hour, at }) => ({ text: hourText(hour), at })),
    now: board.now,
    lines: board.lines.map(({ techId, bars, jobs }) => {
      const tech = week.techs.find((one) => one.id === techId);
      const isOff = techId !== null && offOn(view.timeOff ?? [], techId, day) !== null;
      const full = techId === null ? t("calendar.noTech") : nameOf(tech?.name);
      return {
        techId,
        name: techId === null ? full : names.get(techId) || full,
        isPicked: tech !== undefined && tech === picked,
        isOff,
        bars,
        label: commas([full, jobsText(jobs), isOff ? t("calendar.off") : null]),
      };
    }),
  };
}

/** As `originalText` of job-words, whose door would lead back here. */
export const originalDay = ({ plannedStart }: CalendarJob, timeZone: string): string | null =>
  plannedStart
    ? t("jobs.originally", {
        date: formatDate(plannedStart, { locale: DEFAULT_LOCALE, timeZone, show: "monthDay" }),
      })
    : null;

function lineOf(job: CalendarJob, { now, timeZone }: DayView): Pick<JobRow, "line" | "tone"> {
  const status = t(`status.${statusWord(job.status)}`);
  // Accepted is how a job with a tech is, so only another status is said.
  const calm =
    commas([
      job.address ? shortAddress(job.address) : null,
      isUnderWay(job) || statusWord(job.status) === "accepted" ? null : status,
      originalDay(job, timeZone),
    ]) || status;
  if (statusWord(job.status) === "needs_tech") return { line: calm, tone: "warning" };
  const note = lateNote(job, now);
  if (!note) return { line: calm, tone: "neutral" };
  const { unit, values } = spanOf(minutesSince(note.since, now));
  const time = t(`search.span.${unit}`, values);
  return note.kind === "late"
    ? { line: t("calendar.late", { status, time }), tone: "error" }
    : { line: t("status.on_the_way_for", { time }), tone: "warning" };
}

const isUnderWay = ({ status }: CalendarJob) => status === "on_the_way" || status === "arrived";

function lookOf(job: CalendarJob): JobRow["look"] {
  const { status } = job;
  if (isUnderWay(job)) return "active";
  if (status === "done" || status === "canceled") return "closed";
  return statusWord(status) === "needs_tech" ? "needsTech" : "open";
}

function endOf(job: CalendarJob, title: string, view: DayView): JobEnd | null {
  if (job.techId !== null) {
    const tech = view.week?.techs.find((one) => one.id === job.techId);
    return { kind: "tech", name: nameOf(tech?.name) };
  }
  const route = whoTakesItRoute(job, view.businessId, view.businesses);
  return (
    route && {
      kind: "assign",
      label: t("whoTakesIt.assign"),
      name: t("whoTakesIt.assignJob", { job: title }),
      route,
    }
  );
}

function jobRow(job: CalendarJob, view: DayView): JobRow {
  const name = job.customerName ?? job.jobType.name;
  const at = timeText(job.start, view.timeZone);
  const [time = at, half = ""] = at.split(" ");
  return {
    kind: "job",
    id: job.id,
    time,
    half,
    name,
    about: job.customerName ? job.jobType.name : null,
    ...lineOf(job, view),
    status:
      isUnderWay(job) && !lateNote(job, view.now) ? t(`status.${statusWord(job.status)}`) : null,
    look: lookOf(job),
    dot: job.status === "canceled",
    // With its time: one customer can have two jobs that wait.
    end: endOf(job, commas([name, at]), view),
    opens: view.opens(job),
  };
}

const isFinished = ({ status }: CalendarJob) => status === "done" || status === "canceled";

/**
 * The day's jobs by start. Today has the now line after those that started, and what is finished over it is one
 * line, so the page opens on what is still to do; unless nothing else is left.
 */
export function dayRows(view: DayView, showsDone = false): DayRow[] {
  const jobs = [...(shownJobs(view) ?? [])].sort(
    (a, b) => Date.parse(a.start) - Date.parse(b.start),
  );
  const rowsOf = (some: CalendarJob[]) => some.map((job) => jobRow(job, view));
  if (jobs.length === 0 || nowLine(view.now, view.day, view.timeZone) === null) return rowsOf(jobs);
  const started = jobs.filter((job) => Date.parse(job.start) <= view.now.getTime());
  const now = { kind: "now", time: timeText(view.now, view.timeZone) } as const;
  const ahead = rowsOf(jobs.slice(started.length));
  const done = started.filter(isFinished);
  if (done.length === 0 || done.length === jobs.length) return [...rowsOf(started), now, ...ahead];
  const words = t("calendar.done", { count: done.length });
  return [
    { kind: "done", words, isOpen: showsDone },
    ...rowsOf(showsDone ? started : started.filter((job) => !isFinished(job))),
    now,
    ...ahead,
  ];
}

/** Add a job on a day that has some: the next whole hour, or 9 AM on a day ahead, that the picked tech is free; null when the day is over. */
export function addSlot(view: DayView): Slot | null {
  const { businessId, day, now, timeZone } = view;
  const actions = view.businesses[businessId] ?? [];
  const today = businessClock(now, timeZone);
  if (!actions.includes("job.create") || day < today.day) return null;
  const next = day === today.day ? Math.floor(today.minute / 60) + 1 : FIRST_HOUR;
  const hour = freeHourFrom(next, pickedTech(view) ? (shownJobs(view) ?? []) : [], day, timeZone);
  if (hour === null) return null;
  const start = businessTimeToUtc(day, hour * 60, timeZone);
  return { businessId, scheduledAt: start.toISOString(), tech: slotTech(view) };
}

/** The picked tech, for a new job; an erased person can't get one. */
function slotTech(view: DayView): Slot["tech"] {
  const canAssign = (view.businesses[view.businessId] ?? []).includes("job.assign");
  const picked = canAssign ? pickedTech(view) : undefined;
  return picked?.name ? { id: picked.id, name: picked.name } : null;
}

/** By name while it is a short sentence. */
function whoIsFree(view: DayView): string {
  const techs = view.week?.techs ?? [];
  const picked = pickedTech(view);
  const names = shortNames(techs);
  const asked = picked ? [picked] : techs;
  const atWork = asked.filter(({ id }) => offOn(view.timeOff ?? [], id, view.day) === null);
  if (asked.length > 0 && atWork.length === 0) return offText(view) ?? t("calendar.freeDayOff");
  const isMe = atWork.length === 1 && atWork[0]?.id === view.me;
  if (isMe) return t("calendar.freeDayMe");
  const [one, two, three, more] = atWork.map((tech) => names.get(tech.id) || nameOf(tech.name));
  if (!one || more) return t("calendar.freeDayAll");
  if (!two) return t("calendar.freeDayOne", { name: one });
  if (!three) return t("calendar.freeDayTwo", { one, two });
  return t("calendar.freeDayThree", { one, two, three });
}

/** A day with no jobs in the new look (B937): whose it is, and a new job on it while it is ahead. Null when it has one. */
export function freeDay(
  view: DayView,
): { title: string; body: string | undefined; slot: Slot | null } | null {
  if (shownJobs(view)?.length !== 0) return null;
  const slot = addSlot(view);
  const isOver = view.day < businessClock(view.now, view.timeZone).day;
  const who = whoIsFree(view);
  return {
    title: t(isOver ? "calendar.freeDayOver" : "calendar.freeDay"),
    body: slot ? t("calendar.freeDayAdd", { who }) : isOver ? undefined : who,
    slot,
  };
}

/** The hours of a day with no jobs, each a way to New job while it is ahead; null when the day has one. */
export function emptyDay(
  view: DayView,
): { note: { title: string; body: string } | null; hours: FreeHour[] } | null {
  if (shownJobs(view)?.length !== 0) return null;
  const { businessId, day, now, timeZone } = view;
  const actions = view.businesses[businessId] ?? [];
  const tech = slotTech(view);
  const hours = FREE_HOURS.map((hour) => {
    const start = businessTimeToUtc(day, hour * 60, timeZone);
    const isFree = actions.includes("job.create") && start.getTime() > now.getTime();
    return {
      label: hourText(hour),
      slot: isFree ? { businessId, scheduledAt: start.toISOString(), tech } : null,
    };
  });
  const note = hours.some((hour) => hour.slot)
    ? { title: t("calendar.free"), body: t("calendar.freeBody") }
    : null;
  return { note, hours };
}
