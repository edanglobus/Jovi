// The New job drawer's form as plain data, so its rules are tested without React (F1). The API
// checks everything again; this only keeps a half-filled job from being sent.
// Spec: agent-os/specs/2026-12-18-0900-web-new-job-drawer. The phone has the same rules in
// apps/mobile/src/features/new-job/form.ts with a bigger draft (apt note, urgent, kept tech).
import {
  type CallInput,
  type CustomerLookup,
  type createJob,
  type FieldProblem,
  formatMoney,
  type JobType,
  type LeadSource,
  leadSources,
  toCents,
  toE164,
} from "@jovi/shared";
import { t } from "../../i18n";

/** Who gets it on web: Send to all or I'll take it (Pick techs waits for a web design). */
export const whoChoices = ["all", "self"] as const;
export type Who = (typeof whoChoices)[number];

/** What the owner typed, as typed. Kept in the tab until the job is created. */
export interface NewJobDraft {
  /** Made once per draft, so a retry or "Create anyway" never makes a second job. */
  id: string;
  phone: string;
  customerName: string;
  address: string;
  jobTypeId: string | null;
  /** Text, number and select fields as typed; yes/no fields as booleans. */
  customFields: Record<string, string | boolean>;
  /** Dollars as typed, like "150" or "$150.50". */
  price: string;
  leadSource: LeadSource | null;
  when: "now" | "scheduled";
  /** The picked time in UTC; null until one is picked. */
  scheduledAt: string | null;
  /** The suggestion the address came from (B207); sent only while the address is unchanged. */
  picked: { placeId: string; address: string } | null;
  who: Who;
}

const isRecord = (value: unknown): value is Record<string, unknown> =>
  typeof value === "object" && value !== null && !Array.isArray(value);
const isText = (value: unknown): value is string => typeof value === "string";
const isTextOrNull = (value: unknown) => value === null || isText(value);

/** A draft read back from the tab, or null when it no longer has the draft's shape. */
export function asDraft(value: unknown): NewJobDraft | null {
  if (!isRecord(value)) return null;
  const { customFields, picked } = value;
  const ok =
    [value.id, value.phone, value.customerName, value.address, value.price].every(isText) &&
    isTextOrNull(value.jobTypeId) &&
    isTextOrNull(value.scheduledAt) &&
    (value.leadSource === null || leadSources.includes(value.leadSource as LeadSource)) &&
    (value.when === "now" || value.when === "scheduled") &&
    whoChoices.includes(value.who as Who) &&
    isRecord(customFields) &&
    Object.values(customFields).every((one) => isText(one) || typeof one === "boolean") &&
    (picked === null || (isRecord(picked) && isText(picked.placeId) && isText(picked.address)));
  return ok ? (value as unknown as NewJobDraft) : null;
}

/** Field path (as in the request body) to the words shown under it. */
export type FieldErrors = Record<string, string>;

export type FormProblem =
  | "required"
  | "phoneInvalid"
  | "priceInvalid"
  | "numberInvalid"
  | "jobTypeMissing"
  | "scheduledPast";

export const emptyDraft = (id: string): NewJobDraft => ({
  id,
  phone: "",
  customerName: "",
  address: "",
  jobTypeId: null,
  customFields: {},
  price: "",
  leadSource: null,
  when: "now",
  scheduledAt: null,
  picked: null,
  who: "all",
});

const blank = (value: string | boolean | undefined) =>
  value === undefined || (typeof value === "string" && value.trim() === "");

/** The E.164 number once the phone is a full US number; else null. */
export function lookupPhone(phone: string): string | null {
  const parsed = toE164(phone);
  return parsed.ok ? parsed.value : null;
}

const isNumber = (value: string | boolean) =>
  typeof value === "string" && /^-?\d+(\.\d+)?$/.test(value.trim());

/** "$1,250.50" -> 125050 cents; blank -> null; not money -> undefined. */
function priceCents(price: string): number | null | undefined {
  const compact = price.replace(/[$,\s]/g, "");
  if (compact === "") return null;
  if (!/^\d+(\.\d{1,2})?$/.test(compact)) return undefined;
  return toCents(Number(compact));
}

function customFieldProblems(draft: NewJobDraft, jobType: JobType | undefined) {
  const problems: Record<string, FormProblem> = {};
  for (const field of jobType?.fields ?? []) {
    const value = draft.customFields[field.key];
    const path = `customFields.${field.key}`;
    if (blank(value)) {
      if (field.required) problems[path] = "required";
    } else if (field.type === "number" && value !== undefined && !isNumber(value)) {
      problems[path] = "numberInvalid";
    }
  }
  return problems;
}

/** What blocks sending, by field path. Empty: the form may be sent. */
export function formProblems(
  draft: NewJobDraft,
  jobType: JobType | undefined,
  now: Date,
): Record<string, FormProblem> {
  const problems: Record<string, FormProblem> = {};
  if (blank(draft.phone)) problems.phone = "required";
  else if (lookupPhone(draft.phone) === null) problems.phone = "phoneInvalid";
  if (blank(draft.address)) problems.address = "required";
  if (draft.jobTypeId === null) problems.jobTypeId = "required";
  // Picked, but not in the loaded list (still loading, failed, or gone since the draft).
  else if (jobType === undefined) problems.jobTypeId = "jobTypeMissing";
  Object.assign(problems, customFieldProblems(draft, jobType));
  if (priceCents(draft.price) === undefined) problems.quotedPriceCents = "priceInvalid";
  if (draft.when === "scheduled") {
    if (draft.scheduledAt === null) problems.scheduledAt = "required";
    else if (Date.parse(draft.scheduledAt) <= now.getTime()) problems.scheduledAt = "scheduledPast";
  }
  return problems;
}

export const problemText = (problem: FormProblem): string => t(`newJob.problem.${problem}`);

/** A typed address keeps the pick only while it is the picked text. */
export const withAddress = (draft: NewJobDraft, address: string): NewJobDraft => ({
  ...draft,
  address,
  picked: draft.picked?.address === address ? draft.picked : null,
});

/** A picked suggestion: its full text and its place, so the API can find the area. */
export const fillFromPick = (
  draft: NewJobDraft,
  pick: { text: string; placeId: string },
): NewJobDraft => ({
  ...draft,
  address: pick.text,
  picked: { placeId: pick.placeId, address: pick.text },
});

/** Fills name and address from a known customer, only where nothing was typed. */
export function fillFromCustomer(draft: NewJobDraft, customer: CustomerLookup): NewJobDraft {
  const filled = blank(draft.address) ? withAddress(draft, customer.lastAddress ?? "") : draft;
  return {
    ...filled,
    customerName: blank(draft.customerName) ? (customer.name ?? "") : draft.customerName,
  };
}

/** True while the address is the customer's last one (the "Last used address" note). */
export const isLastAddress = (draft: NewJobDraft, customer: CustomerLookup | null): boolean =>
  customer?.lastAddress != null && !blank(draft.address) && draft.address === customer.lastAddress;

/** "Found: Maria Lopez · 3 jobs" under the phone. */
export const foundLine = (customer: CustomerLookup): string =>
  t("newJob.found", {
    name: customer.name ?? t("newJob.found.noName"),
    jobs: t("newJob.found.jobs", { count: customer.pastJobCount }),
  });

/** "Usual $95–$185" under Price quoted, when the job type has a range. */
export function priceHint(jobType: JobType | undefined): string | null {
  if (!jobType || jobType.priceMinCents === null || jobType.priceMaxCents === null) return null;
  const money = (cents: number) =>
    formatMoney(cents as Parameters<typeof formatMoney>[0], undefined, undefined, {
      trimZeroCents: true,
    });
  return t("newJob.priceHint", {
    min: money(jobType.priceMinCents),
    max: money(jobType.priceMaxCents),
  });
}

export interface WhoOption {
  id: Who;
  selected: boolean;
}

/** The Who gets it rows: none without `job.assign`; I'll take it only with `job.accept`. */
export function whoOptions(input: {
  canAssign: boolean;
  canAccept: boolean;
  who: Who;
}): WhoOption[] {
  if (!input.canAssign) return [];
  const who = input.who === "self" && !input.canAccept ? "all" : input.who;
  const ids: Who[] = input.canAccept ? ["all", "self"] : ["all"];
  return ids.map((id) => ({ id, selected: id === who }));
}

/** What Send job does after create: null = create only. */
export function whoOf(
  draft: NewJobDraft,
  can: { canAssign: boolean; canAccept: boolean },
): Who | null {
  if (!can.canAssign) return null;
  return draft.who === "self" && !can.canAccept ? "all" : draft.who;
}

/** "Send job" for someone who may give the job out; else "Create job". */
export const sendLabel = (canAssign: boolean): string =>
  canAssign ? t("newJob.send") : t("newJob.create");

/** Only this job type's fields, blanks left out, numbers as numbers. */
function customFieldValues(draft: NewJobDraft, jobType: JobType) {
  const values: Record<string, string | number | boolean> = {};
  for (const field of jobType.fields) {
    const value = draft.customFields[field.key];
    if (value === undefined || blank(value)) continue;
    values[field.key] =
      field.type === "number" && typeof value === "string" ? Number(value.trim()) : value;
  }
  return values;
}

const optional = (value: string) => (blank(value) ? undefined : value.trim());

/** The Create job body. Call after formProblems is empty. */
export function toCreateBody(
  draft: NewJobDraft,
  options: { businessId: string; jobType: JobType; allowOpenJob?: boolean },
): CallInput<typeof createJob>["body"] {
  const address = draft.address.trim();
  const body: CallInput<typeof createJob>["body"] = {
    id: draft.id,
    businessId: options.businessId,
    // Sent as E.164, so "(718) 555-0142" and "7185550142" are one customer (F1).
    phone: lookupPhone(draft.phone) ?? draft.phone,
    customerName: optional(draft.customerName),
    address,
    jobTypeId: options.jobType.id,
    // "Now" sends no time, even if one was picked before.
    scheduledAt: draft.when === "scheduled" ? (draft.scheduledAt ?? undefined) : undefined,
    quotedPriceCents: priceCents(draft.price) ?? undefined,
    leadSource: draft.leadSource ?? undefined,
    customFields: customFieldValues(draft, options.jobType),
    allowOpenJob: options.allowOpenJob ?? false,
    placeId: draft.picked?.address.trim() === address ? draft.picked.placeId : undefined,
  };
  // Leave out what was not typed, so the body is what the owner gave.
  return Object.fromEntries(
    Object.entries(body).filter(([, value]) => value !== undefined),
  ) as typeof body;
}

/** The API's 400 details, one message per field path (the first one wins). */
export function fieldErrorsFrom(details: readonly FieldProblem[] | undefined): FieldErrors {
  const errors: FieldErrors = {};
  for (const problem of details ?? []) errors[problem.path] ??= problem.message;
  return errors;
}
