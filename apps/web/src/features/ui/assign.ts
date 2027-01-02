// Assign helpers the calendar and the job drawer share (B263): times, tech rows, the main
// button, the Tech busy words and the "Couldn't assign the job" banner. Plain, tested in node.
// Words keep their `calendar.assign.*` keys.
// Spec: agent-os/specs/2026-12-18-2131-shared-assign-helpers
import {
  addDays,
  businessClock,
  type CalendarJob,
  DEFAULT_LOCALE,
  type FreeTech,
  formatDay,
  GRID_HOURS,
  isFreeTech,
  isGoneCode,
} from "@jovi/shared";
import { t } from "../../i18n";
import type { PillTone } from "./Pill";
import { offThroughText } from "./time-off";

const MINUTE_MS = 60_000;

/** "2:40 PM" from minutes since the business midnight. */
export function timeLabel(minute: number): string {
  const hour = Math.floor(minute / 60);
  return t(hour < 12 ? "calendar.timeAm" : "calendar.timePm", {
    hour: hour % 12 === 0 ? 12 : hour % 12,
    minute: String(minute % 60).padStart(2, "0"),
  });
}

/** "3:10 PM" on the business clock. */
export const timeText = (at: Date, timeZone: string): string =>
  timeLabel(businessClock(at, timeZone).minute);

/** "8 AM", "12 PM" for the hour rail. */
export const hourLabel = (hour: number): string =>
  t(hour % 24 < 12 ? "calendar.hourAm" : "calendar.hourPm", {
    hour: hour % 12 === 0 ? 12 : hour % 12,
  });

/** The hours of a whole day, the midnight after it too (B954). */
export const dayHourLabels = (): string[] =>
  Array.from({ length: GRID_HOURS.to - GRID_HOURS.from + 1 }, (_, i) =>
    hourLabel(GRID_HOURS.from + i),
  );

/** "5:15", no AM / PM: a tech's head ("free until 5:15"). */
export const shortTime = (minute: number): string =>
  t("calendar.timeShort", {
    hour: Math.floor(minute / 60) % 12 === 0 ? 12 : Math.floor(minute / 60) % 12,
    minute: String(minute % 60).padStart(2, "0"),
  });

/** "4:30–5:30 PM"; both periods when they differ ("11:30 AM–12:30 PM"). */
export function rangeText(start: string, minutes: number, timeZone: string): string {
  const from = new Date(start);
  const fromLabel = timeText(from, timeZone);
  const toLabel = timeText(new Date(from.getTime() + minutes * MINUTE_MS), timeZone);
  const [fromClock, fromPeriod] = fromLabel.split(" ");
  const samePeriod = fromPeriod === toLabel.split(" ")[1];
  return t("calendar.assign.range", {
    from: samePeriod ? (fromClock ?? fromLabel) : fromLabel,
    to: toLabel,
  });
}

export interface TechRow {
  id: string;
  name: string;
  /** "Free from 3:10 PM", "Outlet repair 4:30–5:30 PM", "Has this job now". */
  detail: string;
  /** "Free", "Overlaps 30 min", "Now". */
  pill: string;
  tone: PillTone;
  /** The tech who holds the job now cannot be picked. */
  pickable: boolean;
}

type JobsView = { timeZone: string; jobs: readonly CalendarJob[] };

/** The first clash: "Outlet repair 4:30–5:30 PM" when the job is given, else the time only. */
function clashText(tech: FreeTech, view: JobsView): string | null {
  const clash = tech.clashes[0];
  if (!clash) return null;
  const range = rangeText(clash.start, clash.minutes, view.timeZone);
  const shown = view.jobs.find((job) => job.id === clash.jobId);
  return shown ? t("calendar.assign.clash", { job: shown.jobType.name, range }) : range;
}

/** A tech's time: free, overlapping (with which job) or holding the job. */
export function techRow(tech: FreeTech, view: JobsView): TechRow {
  const base = { id: tech.id, name: tech.name };
  if (tech.current) {
    return {
      ...base,
      detail: t("calendar.assign.hasJob"),
      pill: t("calendar.assign.now"),
      tone: "muted",
      pickable: false,
    };
  }
  if (tech.offUntil) {
    return {
      ...base,
      detail: offThroughText(tech.offUntil),
      pill: t("tech.off"),
      tone: "warning",
      pickable: true,
    };
  }
  if (tech.overlapMinutes > 0) {
    return {
      ...base,
      detail: clashText(tech, view) ?? "",
      pill: t("calendar.assign.overlaps", { minutes: tech.overlapMinutes }),
      tone: "warning",
      pickable: true,
    };
  }
  const time = (at: string) => timeText(new Date(at), view.timeZone);
  const { freeFrom, freeUntil } = tech;
  const detail =
    freeFrom && freeUntil
      ? t("calendar.assign.freeBetween", { from: time(freeFrom), to: time(freeUntil) })
      : freeFrom
        ? t("calendar.assign.freeFrom", { time: time(freeFrom) })
        : freeUntil
          ? t("calendar.assign.freeUntil", { time: time(freeUntil) })
          : t("calendar.assign.freeAllDay");
  return { ...base, detail, pill: t("calendar.assign.free"), tone: "success", pickable: true };
}

/** One row per tech, free first, else in the API's order. */
export const techRows = (
  techs: readonly FreeTech[],
  timeZone: string,
  jobs: readonly CalendarJob[] = [],
): TechRow[] =>
  [...techs.filter(isFreeTech), ...techs.filter((tech) => !isFreeTech(tech))].map((tech) =>
    techRow(tech, { timeZone, jobs }),
  );

/** "Pick a tech" (off) until a tech is picked, then "Assign to Dani" or "Move to Dani". */
export const mainButton = (
  kind: "assign" | "move",
  pickedName: string | null,
): { label: string; disabled: boolean } =>
  pickedName === null
    ? { label: t("calendar.assign.pick"), disabled: true }
    : {
        label: t(kind === "assign" ? "calendar.assign.assignTo" : "calendar.assign.moveTo", {
          name: pickedName,
        }),
        disabled: false,
      };

export interface BusyText {
  title: string;
  body: string;
  /** "Free at 5:00 PM", or null when no one else is free. */
  freeAt: string | null;
  /** Free techs to pick instead, in the list's order. */
  free: FreeTech[];
}

/** The 409 tech_busy check (v0-acceptance F11): who and what they overlap, and who is free. */
export function busyText(input: {
  tech: FreeTech;
  techs: readonly FreeTech[];
  job: Pick<CalendarJob, "start">;
  timeZone: string;
  jobs: readonly CalendarJob[];
}): BusyText {
  const { tech, job, timeZone } = input;
  const clash = tech.clashes[0];
  const shown = clash ? input.jobs.find((one) => one.id === clash.jobId) : undefined;
  const { name } = tech;
  const body = !clash
    ? t("calendar.assign.busyShort", { name })
    : shown
      ? t("calendar.assign.busyBody", {
          name,
          job: shown.jobType.name,
          range: rangeText(clash.start, clash.minutes, timeZone),
        })
      : t("calendar.assign.busyBodyTime", {
          name,
          range: rangeText(clash.start, clash.minutes, timeZone),
        });
  const free = input.techs.filter((one) => one.id !== tech.id && isFreeTech(one));
  return {
    title: t("calendar.assign.busyTitle", { name: tech.name }),
    body,
    freeAt:
      free.length > 0
        ? t("calendar.assign.freeAt", { time: timeText(new Date(job.start), timeZone) })
        : null,
    free,
  };
}

/** The same when the person takes the job themselves: nobody reads their own name (B1017). */
export function busySelfText(tech: FreeTech, timeZone: string): { title: string; body: string } {
  const clash = tech.clashes[0];
  return {
    title: t("calendar.assign.busySelfTitle"),
    body: clash
      ? t("calendar.assign.busySelfBody", {
          range: rangeText(clash.start, clash.minutes, timeZone),
        })
      : t("calendar.assign.busySelfShort"),
  };
}

/** No answer came (the client's code for a network failure): Try again sends the same call. */
export const isNetworkFailure = (code: string | null): boolean =>
  code === null || code === "service_unavailable";

/** The "Couldn't assign the job" banner's short reason, by error code. Never names a tech. */
export function assignErrorReason(code: string | null): string {
  if (code === "job_not_open" || code === "illegal_status_change") {
    return t("calendar.assign.failedChanged");
  }
  if (code === "validation_failed") return t("calendar.assign.failedTech");
  if (isGoneCode(code)) return t("calendar.assign.failedGone");
  if (isNetworkFailure(code)) return t("calendar.assign.failedNetwork");
  return t("calendar.assign.failedOther");
}

export type FailureView = { reason: string; onRetry?: () => void } | null;

/** The banner's reason; Try again (the same call) only when no answer came. */
export function failureView<Send>(
  failure: { code: string | null; send: Send } | null,
  retry: (send: Send) => void,
): FailureView {
  if (!failure) return null;
  const { code, send } = failure;
  return {
    reason: assignErrorReason(code),
    onRetry: isNetworkFailure(code) ? () => retry(send) : undefined,
  };
}

/** "Today", "Tomorrow", "Fri, Jan 1". */
export function dayName(day: string, now: Date, timeZone: string): string {
  const today = businessClock(now, timeZone).day;
  if (day === today) return t("jobs.band.today");
  if (day === addDays(today, 1)) return t("jobs.band.tomorrow");
  return formatDay(day, DEFAULT_LOCALE);
}
