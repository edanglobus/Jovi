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
  DEFAULT_LOCALE,
  formatDate,
  formatTime,
  lateNote,
  minutesSince,
  nowLine,
  offDayText,
  offOn,
  spanOf,
  statusWord,
  type TimeOff,
  weekDays,
  weekStart,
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
  techId: string | null;
  /** The team's days off (B624); undefined while not known. */
  timeOff?: readonly TimeOff[] | undefined;
  now: Date;
  businessId: string;
  businesses: BusinessActions;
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
  line: string;
  tone: ListRowTone;
  look: "open" | "needsTech" | "closed";
  /** The red dot of a canceled job. */
  dot: boolean;
  end: JobEnd | null;
  opens: Href | null;
}
export type DayRow = JobRow | { kind: "now"; time: string };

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

const commas = (parts: (string | null)[]) => parts.filter((part) => part).join(", ");
const dayText = (day: string, show: Intl.DateTimeFormatOptions) =>
  new Intl.DateTimeFormat(DEFAULT_LOCALE, { ...show, timeZone: "UTC" }).format(
    new Date(`${day}T00:00:00Z`),
  );
const timeText = (at: string | Date, timeZone: string) =>
  formatTime(at, { locale: DEFAULT_LOCALE, timeZone });
const monthDay = (day: string) => dayText(day, { month: "long", day: "numeric" });
const weekdayText = (day: string) => dayText(day, { weekday: "long" });
const jobsText = (count: number) =>
  count === 0 ? t("calendar.noJobs") : t("calendar.jobs", { count });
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
  const monday = weekStart(view.day);
  return Array.from({ length: 7 }, (_, index) => {
    const day = addDays(monday, index);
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

/** As `originalText` of job-words, whose door would lead back here. */
const originalDay = ({ plannedStart }: CalendarJob, timeZone: string): string | null =>
  plannedStart
    ? t("jobs.originally", {
        date: formatDate(plannedStart, { locale: DEFAULT_LOCALE, timeZone, show: "monthDay" }),
      })
    : null;

function lineOf(job: CalendarJob, { now, timeZone }: DayView): Pick<JobRow, "line" | "tone"> {
  const status = t(`status.${statusWord(job.status)}`);
  // With no customer the job type is the card's name, so the line says where.
  const calm = commas([
    job.customerName ? job.jobType.name : job.address,
    status,
    originalDay(job, timeZone),
  ]);
  if (statusWord(job.status) === "needs_tech") return { line: calm, tone: "warning" };
  const note = lateNote(job, now);
  if (!note) return { line: calm, tone: "neutral" };
  const { unit, values } = spanOf(minutesSince(note.since, now));
  const time = t(`search.span.${unit}`, values);
  return note.kind === "late"
    ? { line: t("calendar.late", { status, time }), tone: "error" }
    : { line: t("status.on_the_way_for", { time }), tone: "warning" };
}

function lookOf({ status }: CalendarJob): JobRow["look"] {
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
    ...lineOf(job, view),
    look: lookOf(job),
    dot: job.status === "canceled",
    // With its time: one customer can have two jobs that wait.
    end: endOf(job, commas([name, at]), view),
    opens: view.opens(job),
  };
}

/** The day's jobs by start; on today the now line sits after those that started. */
export function dayRows(view: DayView): DayRow[] {
  const jobs = [...(shownJobs(view) ?? [])].sort(
    (a, b) => Date.parse(a.start) - Date.parse(b.start),
  );
  const rowsOf = (some: CalendarJob[]) => some.map((job) => jobRow(job, view));
  if (jobs.length === 0 || nowLine(view.now, view.day, view.timeZone) === null) return rowsOf(jobs);
  const started = jobs.filter((job) => Date.parse(job.start) <= view.now.getTime());
  return [
    ...rowsOf(started),
    { kind: "now", time: timeText(view.now, view.timeZone) },
    ...rowsOf(jobs.slice(started.length)),
  ];
}

const hourText = (hour: number) =>
  t(hour < 12 ? "calendar.hourAm" : "calendar.hourPm", { hour: hour % 12 || 12 });

/** The hours of a day with no jobs, each a way to New job while it is ahead; null when the day has one. */
export function emptyDay(
  view: DayView,
): { note: { title: string; body: string } | null; hours: FreeHour[] } | null {
  if (shownJobs(view)?.length !== 0) return null;
  const { businessId, day, now, timeZone } = view;
  const actions = view.businesses[businessId] ?? [];
  const picked = actions.includes("job.assign") ? pickedTech(view) : undefined;
  // An erased person can't get a job.
  const tech = picked?.name ? { id: picked.id, name: picked.name } : null;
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
