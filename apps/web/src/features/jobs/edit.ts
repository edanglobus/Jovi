// Edit job in the job drawer (B273, design jobs-edit-job-drawer): the owner changes a job's
// type, time and length. Sends only what differs from the saved job; the API decides (editJob).
// Spec: agent-os/specs/2026-12-20-2250-owner-job-edit

import {
  type ApiResult,
  businessClock,
  businessTimeToUtc,
  type CalendarJob,
  type CustomFields,
  type FieldDefinition,
  type FreeTech,
  firstNameOf,
  isGoneCode,
  type JobDetail,
  type JobEditExtras,
  type JobStatus,
  type JobType,
  jobEditExtraChanges,
  jobEditExtras,
  type LeadSource,
  type TypedFields,
  typedFieldsOf,
  typedFieldValues,
} from "@jovi/shared";
import { t } from "../../i18n";
import { type LengthChip, lengthChipsFor } from "../new-job";
import { busyText, isNetworkFailure } from "../ui";

/** Statuses a job can still be edited in (the API refuses the rest). */
const OPEN: readonly JobStatus[] = ["new", "offered", "accepted", "on_the_way", "arrived"];

/** Edit job shows for an open job when the person may create jobs and sees every job (display only). */
export const canEditJob = (status: JobStatus, permissions: readonly string[]): boolean =>
  OPEN.includes(status) &&
  permissions.includes("job.create") &&
  permissions.includes("job.view_all");

export interface EditDraft {
  /** The job as the form opened: only what the person changed since is sent, never an older read's rest. */
  from: JobDetail;
  jobTypeId: string;
  /** UTC; null = a Now job left untouched. */
  scheduledAt: string | null;
  /** null = follows the job type (untouched after a type change). */
  durationMinutes: number | null;
  /** The job type's own fields, as typed. */
  customFields: TypedFields;
  /** Address, price, notes, Urgent and where they found us (B628). */
  extras: JobEditExtras;
}

export const startEdit = (job: JobDetail): EditDraft => ({
  from: job,
  jobTypeId: job.jobTypeId,
  scheduledAt: job.scheduledAt,
  durationMinutes: job.durationMinutes,
  customFields: typedFieldsOf(job.customFieldList),
  extras: jobEditExtras(job),
});

/** Another job type starts again from that type's length and empty fields; the same one keeps the picks. */
export const withJobType = (draft: EditDraft, jobTypeId: string): EditDraft =>
  jobTypeId === draft.jobTypeId
    ? draft
    : { ...draft, jobTypeId, durationMinutes: null, customFields: {} };

export const withField = (draft: EditDraft, key: string, value: string | boolean): EditDraft => ({
  ...draft,
  customFields: { ...draft.customFields, [key]: value },
});

export const withExtras = (draft: EditDraft, extras: Partial<JobEditExtras>): EditDraft => ({
  ...draft,
  extras: { ...draft.extras, ...extras },
});

/** The picked type's fields; none for a type that is archived or still loading. */
export const editFields = (draft: EditDraft, jobTypes: readonly JobType[]): FieldDefinition[] =>
  jobTypes.find((type) => type.id === draft.jobTypeId)?.fields ?? [];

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
  customFields?: CustomFields;
  scheduledAt?: string;
  durationMinutes?: number;
  address?: string;
  placeId?: string;
  quotedPriceCents?: number | null;
  taxBasisPoints?: number;
  urgent?: boolean;
  notes?: string | null;
  leadSource?: LeadSource | null;
  /** Only after the owner saw Tech busy. */
  allowOverlap?: boolean;
}

/** Only what the person changed; null when nothing. `fields`: the picked type's. */
export function editBody(draft: EditDraft, fields: readonly FieldDefinition[]): EditBody | null {
  const job = draft.from;
  const typeChanged = draft.jobTypeId !== job.jobTypeId;
  const body: EditBody = { businessId: job.businessId };
  const customFields = typedFieldValues(draft.customFields, fields);
  const saved = typedFieldValues(typedFieldsOf(job.customFieldList), fields);
  const fieldsChanged = fields.some(({ key }) => customFields[key] !== saved[key]);
  // The API takes both or none.
  if (typeChanged || fieldsChanged) {
    Object.assign(body, { jobTypeId: draft.jobTypeId, customFields });
  }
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
  Object.assign(body, jobEditExtraChanges(job, draft.extras));
  return Object.keys(body).length > 1 ? body : null;
}

/** A field of the job type stands under its own path. */
export type EditPlace =
  | "jobType"
  | "startTime"
  | "length"
  | "address"
  | "quotedPriceCents"
  | "taxBasisPoints"
  | "notes"
  | `customFields.${string}`;

/** The job type's problem, or one of a field this list of types doesn't have (an older read). */
export const jobTypeProblem = (
  problems: Partial<Record<EditPlace, string>>,
  fields: readonly FieldDefinition[],
): string | undefined =>
  problems.jobType ??
  Object.entries(problems).find(
    ([path]) =>
      path.startsWith("customFields.") && !fields.some(({ key }) => path === `customFields.${key}`),
  )?.[1];

/** Where a 400's message shows, by its body path; null: in the drawer's banner. */
export function problemField(path: string): EditPlace | null {
  if (path.startsWith("customFields.")) return path as EditPlace;
  if (path === "jobTypeId" || path === "customFields") return "jobType";
  if (path === "scheduledAt") return "startTime";
  if (path === "durationMinutes") return "length";
  if (path === "quotedPriceCents" || path === "taxBasisPoints") return path;
  if (path === "address" || path === "notes") return path;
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

/** The Job card's line: who holds it, or that the techs it was sent to see the changes. */
export function jobLine({ number, status, techName }: JobDetail): string {
  if (techName) return t("jobs.edit.jobLine", { number, name: techName });
  return t(status === "offered" ? "jobs.edit.jobLineOffered" : "jobs.edit.jobLineNoTech", {
    number,
  });
}

/** The new look's head (B959): whose job it is, and who has it. */
export const editHead = ({ number, customer, status, techName }: JobDetail) => ({
  title: customer?.name
    ? t("jobs.edit.titleOf", { name: customer.name, number })
    : t("jobs.edit.titleNoName", { number }),
  facts: techName
    ? t("jobs.edit.hasIt", { name: firstNameOf(techName) })
    : t(status === "offered" ? "jobs.edit.sentTo" : "jobs.edit.noTech"),
});

/** Beside the new look's Save, when someone else has the job. */
export const messageLine = (job: JobDetail, userId: string | null): string | null =>
  job.techId && job.techName && job.techId !== userId
    ? t("jobs.edit.message", { name: firstNameOf(job.techName) })
    : null;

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
  return {
    kind: "failed",
    message: t(isNetworkFailure(code) ? "ui.noAnswer" : "jobs.edit.failed"),
  };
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
