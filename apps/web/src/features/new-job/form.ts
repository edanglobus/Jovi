// The New job drawer's form as plain data, so its rules are tested without React (F1). The API
// checks everything again; this only keeps a half-filled job from being sent.
// Spec: agent-os/specs/2026-12-23-0017-web-new-job-short. The phone has the same rules in
// apps/mobile/src/features/new-job/form.ts with a bigger draft (picked and kept techs).
import {
  addressWithNote,
  type CallInput,
  type Cents,
  type CustomerLookup,
  cleanLines,
  type createJob,
  type FieldProblem,
  formatMoney,
  type JobType,
  jobLengthMinutesSchema,
  type LeadSource,
  leadSources,
  oneLine,
  toE164,
  uuidv7,
} from "@jovi/shared";
import { t } from "../../i18n";
import { centsOfText, type NewJobCustomer, phoneText, priceRangeText } from "../ui";
import { type Who, whoChoices } from "./who";

export const whenChoices = ["now", "today", "scheduled"] as const;
export type When = (typeof whenChoices)[number];

/** What the owner typed, as typed. Kept in the tab until the job is created. */
export interface NewJobDraft {
  /** Made once per draft, so a retry or "Create anyway" never makes a second job. */
  id: string;
  phone: string;
  customerName: string;
  /** Optional; saved on the customer for the receipt and the review request. */
  email: string;
  address: string;
  /** Apt, gate or parking; sent after the address, in the same field. */
  aptNote: string;
  jobTypeId: string | null;
  /** Minutes picked under Length; null = the job type's length (B272). */
  durationMinutes: number | null;
  /** Text, number and select fields as typed; yes/no fields as booleans. */
  customFields: Record<string, string | boolean>;
  /** Dollars as typed, like "150" or "$150.50". */
  price: string;
  /** `scheduled` is Pick a day; the name is older than Later today (B380). */
  when: When;
  /** The picked time in UTC; null until one is picked. */
  scheduledAt: string | null;
  urgent: boolean;
  /** Where the customer found the business; null = not set. */
  leadSource: LeadSource | null;
  /** For the tech. */
  notes: string;
  /** The suggestion the address came from (B207); sent only while the address is unchanged. */
  picked: { placeId: string; address: string } | null;
  who: Who;
  /** The tech picked under One tech. */
  techId: string | null;
}

const isRecord = (value: unknown): value is Record<string, unknown> =>
  typeof value === "object" && value !== null && !Array.isArray(value);
const isText = (value: unknown): value is string => typeof value === "string";
const isTextOrNull = (value: unknown) => value === null || isText(value);

/** Fields added after the first drafts (B272, B366, B380): a draft saved before them reads as these. */
const laterFields = {
  durationMinutes: null,
  aptNote: "",
  urgent: false,
  leadSource: null,
  notes: "",
  techId: null,
} satisfies Partial<NewJobDraft>;

/** A draft read back from the tab, or null when it no longer has the draft's shape. */
export function asDraft(value: unknown): NewJobDraft | null {
  if (!isRecord(value)) return null;
  const draft: Record<string, unknown> = { ...laterFields, ...value };
  const { customFields, picked, durationMinutes, leadSource } = draft;
  const ok =
    [
      draft.id,
      draft.phone,
      draft.customerName,
      draft.email,
      draft.address,
      draft.aptNote,
      draft.price,
      draft.notes,
    ].every(isText) &&
    isTextOrNull(draft.jobTypeId) &&
    isTextOrNull(draft.scheduledAt) &&
    isTextOrNull(draft.techId) &&
    typeof draft.urgent === "boolean" &&
    (leadSource === null || leadSources.includes(leadSource as LeadSource)) &&
    (durationMinutes === null || typeof durationMinutes === "number") &&
    whenChoices.includes(draft.when as When) &&
    whoChoices.includes(draft.who as Who) &&
    isRecord(customFields) &&
    Object.values(customFields).every((one) => isText(one) || typeof one === "boolean") &&
    (picked === null || (isRecord(picked) && isText(picked.placeId) && isText(picked.address)));
  return ok ? (draft as unknown as NewJobDraft) : null;
}

/** Field path (as in the request body) to the words shown under it. */
export type FieldErrors = Record<string, string>;

export type FormProblem =
  | "required"
  | "phoneInvalid"
  | "priceInvalid"
  | "numberInvalid"
  | "jobTypeMissing"
  | "scheduledPast"
  | "lengthInvalid";

export const emptyDraft = (id: string): NewJobDraft => ({
  id,
  phone: "",
  customerName: "",
  email: "",
  address: "",
  jobTypeId: null,
  customFields: {},
  price: "",
  when: "now",
  scheduledAt: null,
  picked: null,
  who: "free",
  ...laterFields,
});

const blank = (value: string | boolean | undefined) =>
  value === undefined || (typeof value === "string" && oneLine(value) === "");

/** The E.164 number once the phone is a full US number; else null. */
export function lookupPhone(phone: string): string | null {
  const parsed = toE164(phone);
  return parsed.ok ? parsed.value : null;
}

const isNumber = (value: string | boolean) =>
  typeof value === "string" && /^-?\d+(\.\d+)?$/.test(value.trim());

/** "$1,250.50" -> 125050 cents; blank -> null; not money -> undefined. */
const priceCents = (price: string): number | null | undefined => centsOfText(price);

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
  if (
    draft.durationMinutes !== null &&
    !jobLengthMinutesSchema.safeParse(draft.durationMinutes).success
  )
    problems.durationMinutes = "lengthInvalid";
  if (draft.when !== "now") {
    if (draft.scheduledAt === null) problems.scheduledAt = "required";
    else if (Date.parse(draft.scheduledAt) <= now.getTime()) problems.scheduledAt = "scheduledPast";
  }
  return problems;
}

export const problemText = (problem: FormProblem): string => t(`newJob.problem.${problem}`);

/** Another job type starts again from that type's length; the same one keeps the pick (B143). */
export const withJobType = (draft: NewJobDraft, jobTypeId: string | null): NewJobDraft => ({
  ...draft,
  jobTypeId,
  durationMinutes: jobTypeId === draft.jobTypeId ? draft.durationMinutes : null,
});

/** The job's length in minutes: the one picked, else the job type's. */
export const draftLength = (draft: NewJobDraft, jobType: JobType): number =>
  draft.durationMinutes ?? jobType.durationMinutes;

const optionalFields = (jobType: JobType | undefined) =>
  (jobType?.fields ?? []).filter((field) => !field.required);

/** Is something typed in the part under "Add price, notes or source"? The type's length is not. */
export const hasMoreValue = (draft: NewJobDraft, jobType: JobType | undefined): boolean =>
  [draft.price, draft.aptNote, draft.email, draft.notes].some((value) => !blank(value)) ||
  draft.durationMinutes !== null ||
  draft.leadSource !== null ||
  draft.urgent ||
  optionalFields(jobType).some((field) => !blank(draft.customFields[field.key]));

const MORE_PATHS = [
  "quotedPriceCents",
  "durationMinutes",
  "customerEmail",
  "notes",
  "leadSource",
  "urgent",
];

/** Is one of the problems on a field of that part? */
export const hasMoreProblem = (errors: FieldErrors, jobType: JobType | undefined): boolean =>
  [...MORE_PATHS, ...optionalFields(jobType).map((field) => `customFields.${field.key}`)].some(
    (path) => errors[path] !== undefined,
  );

/** The Length list: 1 h, 1 h 30 min, 2 h, the shown length when it is another, then Other. */
export function lengthOptions(shown: number): { minutes: number; label: string }[] {
  const isKnown = (lengthChoices as readonly number[]).includes(shown);
  const all = isKnown || shown < 1 ? [...lengthChoices] : [...lengthChoices, shown];
  return all.sort((a, b) => a - b).map((minutes) => ({ minutes, label: chipText(minutes) }));
}

/** The Length chips in minutes (design 212:10536); Other holds any other length. */
export const lengthChoices = [60, 90, 120] as const;

export interface LengthChip {
  /** null: Other. */
  minutes: number | null;
  label: string;
  selected: boolean;
}

/** "1 h", "1 h 30 min", "45 min": the short words on a chip. */
export function chipText(minutes: number): string {
  const hours = Math.floor(minutes / 60);
  const rest = minutes % 60;
  if (hours === 0) return t("newJob.length.chipMinutes", { minutes: rest });
  if (rest === 0) return t("newJob.length.chipHours", { hours });
  return t("newJob.length.chipHoursMinutes", { hours, minutes: rest });
}

/** The Length chips for the shown length (Edit job shows them too, B273). */
export function lengthChipsFor(shown: number): LengthChip[] {
  const onChip = (lengthChoices as readonly number[]).includes(shown);
  return [
    ...lengthChoices.map((minutes) => ({
      minutes,
      label: chipText(minutes),
      selected: minutes === shown,
    })),
    {
      minutes: null,
      label: onChip
        ? t("newJob.length.other")
        : t("newJob.length.otherWith", { length: chipText(shown) }),
      selected: !onChip,
    },
  ];
}

/** The chip equal to the shown length is picked; a length on no chip shows on Other. */
export const lengthChips = (draft: NewJobDraft, jobType: JobType): LengthChip[] =>
  lengthChipsFor(draftLength(draft, jobType));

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

/**
 * New job for a customer (B469): theirs replace the draft's. What was typed for the earlier customer
 * goes, since a gate code must never reach another customer's job, and it is another job: a new id.
 */
export const withCustomer = (draft: NewJobDraft, customer: NewJobCustomer): NewJobDraft => ({
  ...draft,
  id: uuidv7(),
  phone: phoneText(customer.phone),
  customerName: customer.name ?? "",
  address: customer.address ?? "",
  picked: null,
  aptNote: "",
  email: "",
  notes: "",
  customFields: {},
  price: "",
});

/** True while the address is the customer's last one (the "Same as last time" line). */
export const isLastAddress = (draft: NewJobDraft, customer: CustomerLookup | null): boolean =>
  customer?.lastAddress != null && !blank(draft.address) && draft.address === customer.lastAddress;

/** Under the phone: "4 past jobs, last $185.00", the count alone, or "New customer". */
export function foundLine({ pastJobCount, lastJobAmountCents }: CustomerLookup): string {
  if (pastJobCount === 0) return t("newJob.found.new");
  const jobs = t("newJob.found.jobs", { count: pastJobCount });
  return lastJobAmountCents === null
    ? jobs
    : t("newJob.found.last", { jobs, amount: formatMoney(lastJobAmountCents as Cents) });
}

/** "$95 to $185" for the line under Price, when the job type has a range; else "". */
export function usualPrice(jobType: JobType | undefined): string {
  if (!jobType || jobType.priceMinCents === null || jobType.priceMaxCents === null) return "";
  return priceRangeText(jobType.priceMinCents, jobType.priceMaxCents);
}

/** Only this job type's fields, blanks left out, numbers as numbers. */
function customFieldValues(draft: NewJobDraft, jobType: JobType) {
  const values: Record<string, string | number | boolean> = {};
  for (const field of jobType.fields) {
    const value = draft.customFields[field.key];
    if (value === undefined || blank(value)) continue;
    if (typeof value !== "string") values[field.key] = value;
    else values[field.key] = field.type === "number" ? Number(value.trim()) : oneLine(value);
  }
  return values;
}

const optional = (value: string) => (blank(value) ? undefined : value.trim());

/** The Create job body. Call after formProblems is empty. */
export function toCreateBody(
  draft: NewJobDraft,
  options: { businessId: string; jobType: JobType; allowOpenJob?: boolean },
): CallInput<typeof createJob>["body"] {
  // A paste may have a tab or line break the person can't see; the API refuses it (B524).
  const address = oneLine(draft.address);
  const body: CallInput<typeof createJob>["body"] = {
    id: draft.id,
    businessId: options.businessId,
    // Sent as E.164, so "(718) 555-0142" and "7185550142" are one customer (F1).
    phone: lookupPhone(draft.phone) ?? draft.phone,
    customerName: optional(oneLine(draft.customerName)),
    customerEmail: optional(draft.email),
    address: addressWithNote(address, oneLine(draft.aptNote)),
    jobTypeId: options.jobType.id,
    // "Now" sends no time, even if one was picked before.
    scheduledAt: draft.when !== "now" ? (draft.scheduledAt ?? undefined) : undefined,
    quotedPriceCents: priceCents(draft.price) ?? undefined,
    urgent: draft.urgent,
    leadSource: draft.leadSource ?? undefined,
    notes: optional(cleanLines(draft.notes)),
    customFields: customFieldValues(draft, options.jobType),
    // Always the shown length, so the job is booked for what the owner saw.
    durationMinutes: draftLength(draft, options.jobType),
    allowOpenJob: options.allowOpenJob ?? false,
    placeId:
      draft.picked && oneLine(draft.picked.address) === address ? draft.picked.placeId : undefined,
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
