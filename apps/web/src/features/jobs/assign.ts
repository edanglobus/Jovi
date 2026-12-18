// Choose a tech from the job drawer (B255; design calendar-week-and-assign: Assign tech drawer,
// Tech busy, Assign error): when it shows, the tech rows, the main button, the busy check and
// the error reason. Words reuse the calendar's `calendar.assign.*` keys; no code comes from
// features/calendar (B228 is changing it; sharing is a follow-up). Plain, tested in node.
// Spec: agent-os/specs/2026-12-18-1932-web-job-drawer-extras
import { businessClock, type FreeTech, type FreeTechs, type JobStatus } from "@jovi/shared";
import { t } from "../../i18n";
import type { PillTone } from "../ui";

const MINUTE_MS = 60_000;

/** Only a job not taken yet (new, offered), and only with `job.assign` (display only). */
export const chooseTechShown = (status: JobStatus, canAssign: boolean): boolean =>
  canAssign && (status === "new" || status === "offered");

/** "3:10 PM" on the business clock. */
function timeText(at: Date, timeZone: string): string {
  const minute = businessClock(at, timeZone).minute;
  const hour = Math.floor(minute / 60);
  return t(hour < 12 ? "calendar.timeAm" : "calendar.timePm", {
    hour: hour % 12 === 0 ? 12 : hour % 12,
    minute: String(minute % 60).padStart(2, "0"),
  });
}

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
  /** "Free from 3:10 PM", "4:30–5:30 PM", "Has this job now". */
  detail: string;
  /** "Free", "Overlaps 30 min", "Now". */
  pill: string;
  tone: PillTone;
  pickable: boolean;
}

const isFree = (tech: FreeTech) => !tech.current && tech.overlapMinutes === 0;

function techRow(tech: FreeTech, timeZone: string): TechRow {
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
  if (tech.overlapMinutes > 0) {
    const clash = tech.clashes[0];
    return {
      ...base,
      detail: clash ? rangeText(clash.start, clash.minutes, timeZone) : "",
      pill: t("calendar.assign.overlaps", { minutes: tech.overlapMinutes }),
      tone: "warning",
      pickable: true,
    };
  }
  const time = (at: string) => timeText(new Date(at), timeZone);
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
export const techRows = (techs: readonly FreeTech[], timeZone: string): TechRow[] =>
  [...techs.filter(isFree), ...techs.filter((tech) => !isFree(tech))].map((tech) =>
    techRow(tech, timeZone),
  );

/** "Pick a tech" (off) until a tech is picked, then "Assign to Dani". */
export const mainButton = (pickedName: string | null): { label: string; disabled: boolean } =>
  pickedName === null
    ? { label: t("calendar.assign.pick"), disabled: true }
    : { label: t("calendar.assign.assignTo", { name: pickedName }), disabled: false };

/** The Tech busy check's buttons: pick another first, then assign anyway. */
export const busyButtons = (): { main: string; anyway: string } => ({
  main: t("calendar.assign.pickAnother"),
  anyway: t("jobs.assign.anyway"),
});

/** The Tech busy check's title and body: who, and by how much they overlap. */
export function busyText(tech: FreeTech, free: FreeTechs): { title: string; body: string } {
  const clash = tech.clashes[0];
  return {
    title: t("calendar.assign.busyTitle", { name: tech.name }),
    body: clash
      ? t("calendar.assign.busyBodyTime", {
          name: tech.name,
          range: rangeText(clash.start, clash.minutes, free.timeZone),
          jobRange: rangeText(free.start, free.minutes, free.timeZone),
          minutes: tech.overlapMinutes,
        })
      : t("calendar.assign.busyShort", { name: tech.name }),
  };
}

/** No answer came (the client's code for a network failure): Try again sends the same call. */
export const isNetworkFailure = (code: string | null): boolean =>
  code === null || code === "service_unavailable";

/** The "Couldn't assign the job" banner's short reason, by error code (the calendar's words). */
export function assignErrorReason(code: string | null): string {
  if (code === "job_not_open" || code === "illegal_status_change") {
    return t("calendar.assign.failedChanged");
  }
  if (code === "validation_failed") return t("calendar.assign.failedTech");
  if (code === "not_found" || code === "permission_denied") return t("calendar.assign.failedGone");
  if (isNetworkFailure(code)) return t("calendar.assign.failedNetwork");
  return t("calendar.assign.failedOther");
}
