// The calendar in the new look (B909, design/v4/servlex-look/6-jobs.webp): the title, the dots of the seven days, and
// one day as hours with a column for each tech. The page before it: day-list.ts.
// Spec: agent-os/specs/2026-12-28-1400-servlex-look
import {
  businessClock,
  businessTimeToUtc,
  type Calendar,
  type CalendarJob,
  calendarDay,
  DEFAULT_LOCALE,
  dayOpensAt,
  firstNameOf,
  formatTime,
  GRID_HOURS,
  hourText,
  jobStep,
  lanes,
  lateNote,
  minutesSince,
  nowLine,
  offOn,
  placeBlock,
  STEP_LOOK,
  shortNames,
  spanOf,
  stepTextKey,
  weekDays,
  worksAlone,
} from "@jovi/shared";
import type { DayGridColumn, DayGridJob, DayGridProps, DotDay } from "@jovi/ui";
import type { Href } from "expo-router";
import { personName, t } from "../../i18n";
import { type DayView, monthDay, originalDay, weekdayText, weekStrip } from "./day-list";
import type { Slot } from "./slot";

/** Under this a block is too low for its two lines, and for a finger. */
const LEAST_MINUTES = 48;
const DAY_MINUTES = 24 * 60;
/** A press in the hours starts New job on the half hour. */
const SLOT_MINUTES = 30;

const commas = (parts: (string | null)[]) => parts.filter((part) => part).join(", ");
/** A canceled job shows, but it is no work. */
const isWork = ({ status }: CalendarJob) => status !== "canceled";
/** Nobody was asked yet. A job that waits for an answer is not one of them, as on Today. */
const needsTech = ({ status }: CalendarJob) => status === "new";

const workOn = ({ week }: DayView, day: string): CalendarJob[] | null =>
  week
    ? (weekDays(week)
        .find((one) => one.day === day)
        ?.jobs.filter(isWork) ?? [])
    : null;

/** "2 need a tech"; who works alone has jobs that are not taken (B1017). */
const needText = (jobs: readonly CalendarJob[] | null, { week, me }: DayView): string | null => {
  const count = jobs?.filter(needsTech).length ?? 0;
  if (count === 0) return null;
  return t(worksAlone(week?.techs ?? [], me ?? null) ? "calendar.notTaken" : "calendar.needTech", {
    count,
  });
};

/** "8 jobs", "No jobs": a canceled one is no work. Null until the days are read. */
const countText = (jobs: readonly CalendarJob[] | null): string | null =>
  jobs && (jobs.length > 0 ? t("calendar.jobs", { count: jobs.length }) : t("calendar.noJobs"));

const isToday = ({ day, now, timeZone }: DayView) => businessClock(now, timeZone).day === day;

/** "Today", "8 jobs, 2 need a tech"; another day has its weekday, and its date in the line. */
export function gridTitle(view: DayView): { title: string; line: string } {
  const jobs = workOn(view, view.day);
  const words = commas([
    isToday(view) ? null : monthDay(view.day),
    countText(jobs),
    needText(jobs, view),
  ]);
  return {
    title: isToday(view) ? t("calendar.backToToday") : weekdayText(view.day),
    line: words.charAt(0).toUpperCase() + words.slice(1),
  };
}

/** The seven days, with a dot for what the words say. */
export const dotDays = (view: DayView): DotDay[] =>
  weekStrip({ ...view, techId: null }).map((day) => {
    const jobs = workOn(view, day.day);
    const needs = needText(jobs, view);
    return {
      ...day,
      label: commas([
        weekdayText(day.day),
        monthDay(day.day),
        day.isToday ? t("calendar.today") : null,
        countText(jobs),
        needs,
      ]),
      dot: needs ? "needsTech" : jobs?.length ? "accepted" : null,
    };
  });

/** The step in color and words; "25 min late" in place of it. */
function stepOf(
  job: CalendarJob,
  now: Date,
  isAlone: boolean,
): Pick<DayGridJob, "color" | "isOver"> & { words: string } {
  const late = lateNote(job, now);
  if (late?.kind === "late") {
    const { unit, values } = spanOf(minutesSince(late.since, now));
    return {
      color: "late",
      isOver: false,
      words: t("calendar.lateBy", { time: t(`search.span.${unit}`, values) }),
    };
  }
  const step = jobStep(job);
  // Gray: red is for what still needs somebody.
  if (!step) return { color: "waiting", isOver: true, words: t("status.canceled") };
  return {
    color: STEP_LOOK[step].color,
    isOver: step === "done",
    words: t(isAlone && step === "needs_tech" ? "day.tile.notTaken" : stepTextKey(step)),
  };
}

type Person = { id: string | null; name: string; full: string };

/** "No tech" first, the techs, then "You". Who works alone has "Not taken", and only with a job there. */
function people({ techs, jobs }: Calendar, me: string): Person[] {
  const short = shortNames(techs);
  const others = techs.filter(({ id }) => id !== me);
  const own = techs.filter(({ id }) => id === me);
  const isAlone = worksAlone(techs, me);
  const isOpen = jobs.some(({ techId }) => techId === null);
  const nobody = t(isAlone ? "day.tile.notTaken" : "calendar.noTech");
  const noTech = { id: null, name: nobody, full: nobody };
  return [
    ...(isAlone && !isOpen ? [] : [noTech]),
    ...others.map(({ id, name }) => {
      const full = personName(name || null);
      return { id, name: short.get(id) || full, full };
    }),
    ...own.map(({ id }) => ({ id, name: t("calendar.you"), full: t("calendar.you") })),
  ];
}

interface Opens {
  onOpen: (route: Href) => void;
  onSlot: (slot: Slot) => void;
}

function blockOf(
  job: CalendarJob,
  day: Calendar,
  person: Person,
  view: DayView,
  { onOpen }: Opens,
) {
  const { timeZone } = day;
  const name = job.customerName ?? job.jobType.name;
  const work = job.customerName ? job.jobType.name : null;
  const step = stepOf(job, view.now, worksAlone(view.week?.techs ?? [], view.me ?? null));
  const route = view.opens(job);
  return {
    id: job.id,
    title: job.customerName ? firstNameOf(name) || name : name,
    line: work ?? step.words,
    color: step.color,
    isOver: step.isOver,
    label: commas([
      formatTime(job.start, { locale: DEFAULT_LOCALE, timeZone }),
      name,
      work,
      step.words,
      originalDay(job, timeZone),
      // "Needs a tech" says it already; "40 min late" does not.
      job.techId === null && step.color !== "late" ? null : person.full,
    ]),
    ...(route && { onPress: () => onOpen(route) }),
  };
}

/** Two jobs at one time stand side by side; a short one takes the room its words need. */
function blocksOf(person: Person, day: Calendar, view: DayView, opens: Opens): DayGridJob[] {
  const own = day.jobs.filter(({ techId }) => techId === person.id);
  const tall = own.map((job) => {
    const { startMinute, minutes } = placeBlock(job, day.from, day.timeZone);
    return {
      job,
      // The day ends at midnight: a short job right before it moves up, so its words show.
      startMinute: Math.min(startMinute, DAY_MINUTES - LEAST_MINUTES),
      minutes: Math.max(minutes, LEAST_MINUTES),
    };
  });
  const placed = lanes(
    // From where each is drawn: a done job stands before its close.
    tall.map(({ job, startMinute, minutes }) => ({
      ...job,
      status: "accepted" as const,
      start: businessTimeToUtc(day.from, startMinute, day.timeZone).toISOString(),
      minutes,
    })),
    day.from,
    day.timeZone,
  );
  return tall.map(({ job, startMinute, minutes }) => ({
    ...blockOf(job, day, person, view, opens),
    start: startMinute,
    minutes,
    ...(placed.get(job.id) ?? { lane: 0, of: 1 }),
  }));
}

/** New job from an empty place: the half hour it is in; null in the past or without the right. */
export function slotAt(view: DayView, techId: string | null, minute: number): Slot | null {
  const { businessId, businesses, day, now, timeZone, week } = view;
  const actions = businesses[businessId] ?? [];
  const at = Math.floor(minute / SLOT_MINUTES) * SLOT_MINUTES;
  const start = businessTimeToUtc(day, at, timeZone);
  if (!actions.includes("job.create") || start.getTime() <= now.getTime()) return null;
  // An erased person can't get a job.
  const tech = actions.includes("job.assign")
    ? week?.techs.find(({ id }) => id === techId)
    : undefined;
  return {
    businessId,
    scheduledAt: start.toISOString(),
    tech: tech?.name ? { id: tech.id, name: tech.name } : null,
  };
}

/** Null until the week is read. */
export function dayGrid(view: DayView, me: string, opens: Opens): DayGridProps | null {
  if (!view.week) return null;
  const day = calendarDay(view.week, view.day);
  const columns = people(day, me).map((person): DayGridColumn => {
    const isOff = person.id !== null && offOn(view.timeOff ?? [], person.id, view.day) !== null;
    return {
      id: person.id ?? "none",
      name: person.name,
      ...(person.id === null && { color: "needsTech" as const }),
      ...(isOff && { under: t("calendar.off") }),
      jobs: blocksOf(person, day, view, opens),
      onPressAt: (at) => {
        const slot = slotAt(view, person.id, at);
        if (slot) opens.onSlot(slot);
      },
    };
  });
  return {
    label: t("calendar.techs"),
    hours: Array.from({ length: GRID_HOURS.to }, (_, hour) => hourText(hour)),
    end: hourText(GRID_HOURS.to),
    opensAt: dayOpensAt(day, view.now),
    now: nowLine(view.now, view.day, day.timeZone),
    columns,
  };
}
