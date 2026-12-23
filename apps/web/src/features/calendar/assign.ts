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
  statusWord,
} from "@jovi/shared";
import { t } from "../../i18n";
import { type BusyText, busyText, rangeText, timeText } from "../ui";
import { placeBlock } from "./calendar";

// Shared with the job drawer (B263), under the names the drawer and hook use.
export {
  assignErrorReason,
  failureView,
  isNetworkFailure,
  mainButton,
  rangeText,
  type TechRow,
  techRow,
} from "../ui";

export type DrawerKind = "assign" | "move";

/** new, offered: assign. accepted, on_the_way, arrived: move (B234, GitHub issue 333). Closed: nothing. */
export function drawerKind(status: JobStatus): DrawerKind | null {
  if (status === "new" || status === "offered") return "assign";
  if (status === "accepted" || status === "on_the_way" || status === "arrived") return "move";
  return null;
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
    time: timeText(new Date(job.start), calendar.timeZone),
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

export type BusyDialog = BusyText;

/** The 409 tech_busy check (v0-acceptance F11): who and what they overlap, and who is free. */
export const busyDialog = busyText;

// Spec: agent-os/specs/2026-12-18-1930-calendar-assign-header (B228)
const DOT = " · ";

/**
 * The line above the drawer's title: "#11852 · Needs a tech · offered to 2", "#11838 · Accepted · Dani".
 * job is null while the free techs answer loads or after it fails: the status alone, as before.
 */
export function headerLine(input: {
  status: JobStatus;
  job: FreeTechsJob | null;
  holder: string | null;
}): string {
  const status = t(`status.${statusWord(input.status)}`);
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
