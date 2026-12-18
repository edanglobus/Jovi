// Assign or move a job from the web calendar (F1, F11; design calendar-week-and-assign): which
// block opens which drawer, the tech rows, the preview block, the Tech busy check and the error
// reasons. Plain so it is tested in node; the drawer and hook only show and send.
// Spec: agent-os/specs/2026-12-15-2050-web-calendar-assign
import {
  businessClock,
  type Calendar,
  type CalendarJob,
  type Cents,
  DEFAULT_LOCALE,
  type FreeTech,
  type FreeTechsJob,
  formatMoney,
  type JobStatus,
  shiftDay,
} from "@jovi/shared";
import { t } from "../../i18n";
import type { PillTone } from "../ui";
import { placeBlock, timeLabel } from "./calendar";

export type DrawerKind = "assign" | "move";

/** new, offered: assign. accepted, on_the_way, arrived: move (B234, GitHub issue 333). Closed: nothing. */
export function drawerKind(status: JobStatus): DrawerKind | null {
  if (status === "new" || status === "offered") return "assign";
  if (status === "accepted" || status === "on_the_way" || status === "arrived") return "move";
  return null;
}

const MINUTE_MS = 60_000;

/** Minutes since the business midnight of an instant (the clock on the wall there). */
const minuteOf = (at: Date, timeZone: string): number => businessClock(at, timeZone).minute;

/** "4:30–5:30 PM"; both periods when they differ ("11:30 AM–12:30 PM"). */
export function rangeText(start: string, minutes: number, timeZone: string): string {
  const from = new Date(start);
  const to = new Date(from.getTime() + minutes * MINUTE_MS);
  const fromLabel = timeLabel(minuteOf(from, timeZone));
  const toLabel = timeLabel(minuteOf(to, timeZone));
  const period = (label: string) => label.split(" ")[1];
  const shortFrom =
    period(fromLabel) === period(toLabel) ? (fromLabel.split(" ")[0] ?? fromLabel) : fromLabel;
  return t("calendar.assign.range", { from: shortFrom, to: toLabel });
}

/** "1 hour", "2 hours", "45 min", "1 hr 30 min". */
export function lengthText(minutes: number): string {
  const hours = Math.floor(minutes / 60);
  const rest = minutes % 60;
  if (hours === 0) return t("calendar.assign.minutes", { minutes: rest });
  if (rest > 0) return t("calendar.assign.hoursMinutes", { hours, minutes: rest });
  return t("calendar.assign.hours", { count: hours });
}

/** "Today", "Tomorrow" or "Fri, Dec 12": the job's business day seen from now. */
function dayWord(start: string, now: Date, timeZone: string): string {
  const day = businessClock(new Date(start), timeZone).day;
  const today = businessClock(now, timeZone).day;
  // Calendar days, not now + 24h: a DST day is 23 or 25 hours long.
  const tomorrow = shiftDay(today, "day", 1);
  if (day === today) return t("calendar.assign.today");
  if (day === tomorrow) return t("calendar.assign.tomorrow");
  return new Intl.DateTimeFormat(DEFAULT_LOCALE, {
    timeZone: "UTC",
    weekday: "short",
    month: "short",
    day: "numeric",
  }).format(new Date(`${day}T00:00:00Z`));
}

/** The drawer's When: "Today, 5:00–6:00 PM · about 1 hour". */
export const whenLine = (job: CalendarJob, now: Date, timeZone: string): string =>
  t("calendar.assign.whenLine", {
    day: dayWord(job.start, now, timeZone),
    range: rangeText(job.start, job.minutes, timeZone),
    length: lengthText(job.minutes),
  });

export interface TechRow {
  name: string;
  /** "Free from 3:10 PM", "Outlet repair 4:30–5:30 PM", "Has this job now". */
  detail: string;
  /** "Free", "Overlaps 30 min", "Now". */
  pill: string;
  tone: PillTone;
  /** The tech who holds the job now cannot be picked. */
  pickable: boolean;
}

/** What the held calendar shows of a tech's time: free, overlapping (with which job) or holding it. */
export function techRow(
  tech: FreeTech,
  view: { timeZone: string; jobs: readonly CalendarJob[] },
): TechRow {
  const { timeZone } = view;
  const time = (at: string) => timeLabel(minuteOf(new Date(at), timeZone));
  if (tech.current) {
    return {
      name: tech.name,
      detail: t("calendar.assign.hasJob"),
      pill: t("calendar.assign.now"),
      tone: "muted",
      pickable: false,
    };
  }
  if (tech.overlapMinutes > 0) {
    return {
      name: tech.name,
      detail: clashText(tech, view) ?? "",
      pill: t("calendar.assign.overlaps", { minutes: tech.overlapMinutes }),
      tone: "warning",
      pickable: true,
    };
  }
  const { freeFrom, freeUntil } = tech;
  const detail =
    freeFrom && freeUntil
      ? t("calendar.assign.freeBetween", { from: time(freeFrom), to: time(freeUntil) })
      : freeFrom
        ? t("calendar.assign.freeFrom", { time: time(freeFrom) })
        : freeUntil
          ? t("calendar.assign.freeUntil", { time: time(freeUntil) })
          : t("calendar.assign.freeAllDay");
  return {
    name: tech.name,
    detail,
    pill: t("calendar.assign.free"),
    tone: "success",
    pickable: true,
  };
}

/** The first clash: "Outlet repair 4:30–5:30 PM" when it is on the calendar, else the time only. */
function clashText(
  tech: FreeTech,
  view: { timeZone: string; jobs: readonly CalendarJob[] },
): string | null {
  const clash = tech.clashes[0];
  if (!clash) return null;
  const range = rangeText(clash.start, clash.minutes, view.timeZone);
  const shown = view.jobs.find((job) => job.id === clash.jobId);
  return shown ? t("calendar.assign.clash", { job: shown.jobType.name, range }) : range;
}

/**
 * Under the list, what the API does (B234): assigning ends the open offer; the picked tech gets
 * a push; a move tells the tech who holds the job and the picked one, never the customer.
 */
export function drawerNote(input: {
  kind: DrawerKind;
  status: JobStatus;
  holder: string | null;
  picked: string | null;
}): string | null {
  const { holder, picked } = input;
  if (input.kind === "assign") {
    const offered = input.status === "offered";
    if (picked === null) return offered ? t("calendar.assign.endsOffer") : null;
    return t(offered ? "calendar.assign.endsOfferPush" : "calendar.assign.assignPush", {
      name: picked,
    });
  }
  if (holder === null) return null;
  return picked === null
    ? t("calendar.assign.movePush", { name: holder })
    : t("calendar.assign.moveBothPush", { holder, name: picked });
}

/** "Pick a tech" (off) until a tech is picked, then "Assign to Dani" or "Move to Dani". */
export const mainButton = (
  kind: DrawerKind,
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

/** The Tech busy check's second button: "Assign to Mike anyway" or "Move to Mike anyway". */
export const anywayLabel = (kind: DrawerKind, name: string): string =>
  t(kind === "assign" ? "calendar.assign.assignAnyway" : "calendar.assign.moveAnyway", { name });

export interface PreviewBlock {
  techId: string;
  startMinute: number;
  minutes: number;
  title: string;
  /** "Dani · 5:00 PM · preview" or "Mike · 5:00 PM · overlaps". */
  detail: string;
}

/** Where the job lands in the picked tech's Day column (dashed, the job's own block stays). */
export function previewBlock(job: CalendarJob, tech: FreeTech, calendar: Calendar): PreviewBlock {
  const { startMinute, minutes } = placeBlock(job, calendar.from, calendar.timeZone);
  const words = {
    name: tech.name,
    time: timeLabel(minuteOf(new Date(job.start), calendar.timeZone)),
  };
  return {
    techId: tech.id,
    startMinute,
    minutes,
    title: job.jobType.name,
    detail: t(
      tech.overlapMinutes > 0 ? "calendar.assign.overlapsPreview" : "calendar.assign.preview",
      words,
    ),
  };
}

export interface BusyDialog {
  title: string;
  body: string;
  /** "Free at 5:00 PM", or null when no one else is free. */
  freeAt: string | null;
  /** Free techs to pick instead, in the list's order. */
  free: FreeTech[];
}

/** The 409 tech_busy check (v0-acceptance F11): who and what they overlap, and who is free. */
export function busyDialog(input: {
  tech: FreeTech;
  techs: readonly FreeTech[];
  job: CalendarJob;
  timeZone: string;
  jobs: readonly CalendarJob[];
}): BusyDialog {
  const { tech, job, timeZone } = input;
  const clash = tech.clashes[0];
  const shown = clash ? input.jobs.find((one) => one.id === clash.jobId) : undefined;
  const words = {
    name: tech.name,
    jobRange: rangeText(job.start, job.minutes, timeZone),
    minutes: tech.overlapMinutes,
  };
  const body = !clash
    ? t("calendar.assign.busyShort", { name: tech.name })
    : shown
      ? t("calendar.assign.busyBody", {
          ...words,
          job: shown.jobType.name,
          range: rangeText(clash.start, clash.minutes, timeZone),
        })
      : t("calendar.assign.busyBodyTime", {
          ...words,
          range: rangeText(clash.start, clash.minutes, timeZone),
        });
  const free = input.techs.filter(
    (one) => one.id !== tech.id && !one.current && one.overlapMinutes === 0,
  );
  return {
    title: t("calendar.assign.busyTitle", { name: tech.name }),
    body,
    freeAt:
      free.length > 0
        ? t("calendar.assign.freeAt", {
            time: timeLabel(minuteOf(new Date(job.start), timeZone)),
          })
        : null,
    free,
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
  if (code === "not_found" || code === "permission_denied") return t("calendar.assign.failedGone");
  if (isNetworkFailure(code)) return t("calendar.assign.failedNetwork");
  return t("calendar.assign.failedOther");
}

// Spec: agent-os/specs/2026-12-18-1930-calendar-assign-header (B228)
const DOT = " · ";

/**
 * The line above the drawer's title: "#11852 · Offered · offered to 2", "#11838 · Accepted · Dani".
 * job is null while the free techs answer loads or after it fails: the status alone, as before.
 */
export function headerLine(input: {
  status: JobStatus;
  job: FreeTechsJob | null;
  holder: string | null;
}): string {
  const status = t(`status.${input.status}`);
  const { job, holder } = input;
  if (!job) return status;
  const parts = [t("jobs.number", { number: job.number }), status];
  if (holder) parts.push(holder);
  else if (job.offeredTo > 0) parts.push(t("calendar.assign.offeredTo", { count: job.offeredTo }));
  return parts.join(DOT);
}

/** The Customer row: "Jordan Patel · $95 quoted", either part alone, or null for no row. */
export function customerLine(job: FreeTechsJob | null): string | null {
  if (!job) return null;
  const parts: string[] = [];
  if (job.customerName) parts.push(job.customerName);
  if (job.quotedPriceCents !== null) {
    const price = formatMoney(job.quotedPriceCents as Cents, DEFAULT_LOCALE, "USD", {
      trimZeroCents: true,
    });
    parts.push(t("calendar.assign.quoted", { price }));
  }
  return parts.length > 0 ? parts.join(DOT) : null;
}
