// Edit job in the job drawer (B273, design jobs-edit-job-drawer): the owner changes a job's
// type, time and length. Sends only what differs from the saved job; the API decides (editJob).
// Spec: agent-os/specs/2026-12-20-2250-owner-job-edit

import {
  type ApiResult,
  addDays,
  businessClock,
  businessTimeToUtc,
  type CalendarJob,
  DEFAULT_LOCALE,
  type FreeTech,
  isGoneCode,
  type JobDetail,
  type JobStatus,
  type JobType,
} from "@jovi/shared";
import { t } from "../../i18n";
import { type LengthChip, lengthChipsFor } from "../new-job";
import { busyText, isNetworkFailure, timeLabel } from "../ui";

/** Statuses a job can still be edited in (the API refuses the rest). */
const OPEN: readonly JobStatus[] = ["new", "offered", "accepted", "on_the_way", "arrived"];

/** Edit job shows for an open job when the person may create jobs and sees every job (display only). */
export const canEditJob = (status: JobStatus, permissions: readonly string[]): boolean =>
  OPEN.includes(status) &&
  permissions.includes("job.create") &&
  permissions.includes("job.view_all");

export interface EditDraft {
  jobTypeId: string;
  /** UTC; null = a Now job left untouched. */
  scheduledAt: string | null;
  /** null = follows the job type (untouched after a type change). */
  durationMinutes: number | null;
}

export const startEdit = (job: JobDetail): EditDraft => ({
  jobTypeId: job.jobTypeId,
  scheduledAt: job.scheduledAt,
  durationMinutes: job.durationMinutes,
});

/** Another job type starts again from that type's length; the same one keeps the pick. */
export const withJobType = (draft: EditDraft, jobTypeId: string): EditDraft =>
  jobTypeId === draft.jobTypeId ? draft : { ...draft, jobTypeId, durationMinutes: null };

export const withLength = (draft: EditDraft, durationMinutes: number): EditDraft => ({
  ...draft,
  durationMinutes,
});

export const withStart = (draft: EditDraft, scheduledAt: string): EditDraft => ({
  ...draft,
  scheduledAt,
});

export interface EditBody {
  businessId: string;
  jobTypeId?: string;
  customFields?: Record<string, never>;
  scheduledAt?: string;
  durationMinutes?: number;
  /** Only after the owner saw Tech busy. */
  allowOverlap?: boolean;
}

/** Only what differs from the saved job; null when nothing does. A new type sends no custom fields. */
export function editBody(job: JobDetail, draft: EditDraft): EditBody | null {
  const typeChanged = draft.jobTypeId !== job.jobTypeId;
  const body: EditBody = { businessId: job.businessId };
  if (typeChanged) Object.assign(body, { jobTypeId: draft.jobTypeId, customFields: {} });
  if (draft.scheduledAt !== null && draft.scheduledAt !== job.scheduledAt) {
    body.scheduledAt = draft.scheduledAt;
  }
  // Untouched after a type change: the API gives the job the new type's length.
  if (
    draft.durationMinutes !== null &&
    (typeChanged || draft.durationMinutes !== job.durationMinutes)
  ) {
    body.durationMinutes = draft.durationMinutes;
  }
  return Object.keys(body).length > 1 ? body : null;
}

export type EditPlace = "jobType" | "startTime" | "length";

/** Where a 400's message shows, by its body path; null: in the drawer's banner. */
export function problemField(path: string): EditPlace | null {
  if (path === "jobTypeId" || path === "customFields" || path.startsWith("customFields.")) {
    return "jobType";
  }
  if (path === "scheduledAt") return "startTime";
  if (path === "durationMinutes") return "length";
  return null;
}

/** The shown length: the one picked, else the job's own (same type), else the new type's. */
export function shownLength(
  draft: EditDraft,
  job: JobDetail,
  jobTypes: readonly JobType[],
): number {
  if (draft.durationMinutes !== null) return draft.durationMinutes;
  if (draft.jobTypeId === job.jobTypeId) return job.durationMinutes;
  return (
    jobTypes.find((type) => type.id === draft.jobTypeId)?.durationMinutes ?? job.durationMinutes
  );
}

/** New job's chips for the shown length. */
export const editLengthChips = (
  draft: EditDraft,
  job: JobDetail,
  jobTypes: readonly JobType[],
): LengthChip[] => lengthChipsFor(shownLength(draft, job, jobTypes));

/** The shown time: the picked one, else the saved one, else the created time (a Now job). */
export const shownTime = (draft: EditDraft, job: JobDetail): string =>
  draft.scheduledAt ?? job.createdAt;

export interface EditOption {
  value: string;
  label: string;
}

/** The job type choices: the business's live types, and the job's own row if it was archived. */
export function jobTypeOptions(job: JobDetail, jobTypes: readonly JobType[]): EditOption[] {
  const live = jobTypes.map((type) => ({ value: type.id, label: type.name }));
  return live.some((one) => one.value === job.jobTypeId)
    ? live
    : [{ value: job.jobTypeId, label: job.jobType.name }, ...live];
}

/** How far ahead Date offers days. */
const DATE_DAYS = 60;

const dayLabel = (day: string, today: string): string => {
  // Noon UTC of the day reads as that day in every US zone.
  const at = new Date(`${day}T12:00:00.000Z`);
  const format = (options: Intl.DateTimeFormatOptions) =>
    new Intl.DateTimeFormat(DEFAULT_LOCALE, { timeZone: "UTC", ...options }).format(at);
  return day === today
    ? t("jobs.edit.today", { day: format({ month: "short", day: "numeric" }) })
    : format({ weekday: "short", month: "short", day: "numeric" });
};

/** Date: the shown day, then today and the next days, in the business zone. */
export function dateOptions(shown: string, now: Date, timeZone: string): EditOption[] {
  const today = businessClock(now, timeZone).day;
  const shownDay = businessClock(new Date(shown), timeZone).day;
  const days = Array.from({ length: DATE_DAYS }, (_, i) => addDays(today, i));
  if (!days.includes(shownDay)) days.unshift(shownDay);
  return days.map((day) => ({ value: day, label: dayLabel(day, today) }));
}

/** Start time steps, in minutes. */
const STEP_MINUTES = 15;

/** Start time: every quarter hour, and the shown time when it is off the steps. */
export function timeOptions(shown: string, timeZone: string): EditOption[] {
  const minute = businessClock(new Date(shown), timeZone).minute;
  const steps = Array.from({ length: (24 * 60) / STEP_MINUTES }, (_, i) => i * STEP_MINUTES);
  if (!steps.includes(minute)) steps.push(minute);
  return steps
    .sort((a, b) => a - b)
    .map((step) => ({ value: String(step), label: timeLabel(step) }));
}

/** The shown time moved to another day (same wall time) or another minute (same day), as UTC. */
export function movedTime(
  shown: string,
  timeZone: string,
  change: { day?: string; minute?: number },
): string {
  const clock = businessClock(new Date(shown), timeZone);
  return businessTimeToUtc(
    change.day ?? clock.day,
    change.minute ?? clock.minute,
    timeZone,
  ).toISOString();
}

/** The Job card's line: who holds it, and that offered jobs get the new time. */
export const jobLine = (job: JobDetail): string =>
  job.techName
    ? t("jobs.edit.jobLine", { number: job.number, name: job.techName })
    : t("jobs.edit.jobLineNoTech", { number: job.number });

/** The push line, when someone other than the signed-in person holds the job. */
export const pushLine = (job: JobDetail, userId: string | null): string | null =>
  job.techId && job.techName && job.techId !== userId
    ? t("jobs.edit.push", { name: job.techName })
    : null;

/** The calendar's Tech busy words for the edit's 409: the busy jobs found in the day's calendar. */
export function editBusyText(input: {
  job: JobDetail;
  busyJobIds: readonly string[];
  start: string;
  minutes: number;
  timeZone: string;
  calendarJobs: readonly CalendarJob[];
}): { title: string; body: string } {
  const { job, start, minutes, timeZone } = input;
  const busy = input.calendarJobs.filter((one) => input.busyJobIds.includes(one.id));
  const startMs = Date.parse(start);
  const endMs = startMs + minutes * 60_000;
  const overlap = busy.reduce((sum, one) => {
    const from = Date.parse(one.start);
    const to = from + one.minutes * 60_000;
    return sum + Math.max(0, Math.min(endMs, to) - Math.max(startMs, from)) / 60_000;
  }, 0);
  const tech: FreeTech = {
    id: job.techId ?? "",
    name: job.techName ?? "",
    current: true,
    overlapMinutes: Math.round(overlap),
    freeFrom: null,
    freeUntil: null,
    jobsThatDay: 0, // busyText does not read it
    clashes: busy.map((one) => ({ jobId: one.id, start: one.start, minutes: one.minutes })),
  };
  const { title, body } = busyText({
    tech,
    techs: [],
    job: { start, minutes },
    timeZone,
    jobs: input.calendarJobs,
  });
  return { title, body };
}

/** What a save's answer means for the drawer. */
export type EditAnswer =
  | { kind: "edited" }
  | { kind: "tech_busy"; busyJobIds: string[] }
  /** 400: messages under their fields, and the rest in the banner. */
  | { kind: "invalid"; problems: Partial<Record<EditPlace, string>>; general: string | null }
  /** Refused, or a closed job: the job reads again. */
  | { kind: "gone"; message: string }
  | { kind: "failed"; message: string };

export function editAnswer(result: ApiResult<unknown>): EditAnswer {
  if (result.ok) return { kind: "edited" };
  const { code, details = [] } = result.error;
  if (code === "tech_busy") {
    const busyJobIds = details.filter((d) => d.path === "busyJobIds").map((d) => d.message);
    return { kind: "tech_busy", busyJobIds };
  }
  if (code === "validation_failed" && details.length > 0) {
    const problems: Partial<Record<EditPlace, string>> = {};
    let general: string | null = null;
    for (const detail of details) {
      const place = problemField(detail.path);
      if (place) problems[place] ??= detail.message;
      else general ??= detail.message;
    }
    return { kind: "invalid", problems, general };
  }
  if (result.status === 404 || code === "not_found" || code === "illegal_status_change") {
    return { kind: "gone", message: t("jobs.edit.gone") };
  }
  if (isGoneCode(code)) return { kind: "gone", message: t("jobs.edit.lateNoAccess") };
  return { kind: "failed", message: t("jobs.edit.failed") };
}

type Refusal = Extract<ApiResult<unknown>, { ok: false }>;

/** Why a save failed, said after its form went (B550). One that may have saved says to look. */
export function lateEditReason({ status = 0, error }: Refusal): string {
  const { code, details = [] } = error;
  if (code === "tech_busy") return t("jobs.assign.lateBusy");
  if (code === "validation_failed" && details[0]) return details[0].message;
  if (status === 403) return t("jobs.edit.lateNoAccess");
  if (status === 404 || code === "illegal_status_change") return t("jobs.edit.gone");
  if (isNetworkFailure(code)) return t("jobs.edit.lateNoAnswer");
  return t(status >= 500 ? "jobs.edit.lateMaybe" : "jobs.edit.lateOther");
}
