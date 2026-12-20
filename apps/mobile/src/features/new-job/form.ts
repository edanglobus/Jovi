// The New job form as plain data, so the rules the screen shows are tested without React (F1).
// The API checks everything again; this only keeps a half-filled job from being sent.
import {
  type Customer,
  type createJob,
  customerEmailSchema,
  type FieldProblem,
  type JobType,
  jobLengthMinutesSchema,
  type LeadSource,
  leadSources,
  type RandomBytes,
  toCents,
  toE164,
  uuidv7,
} from "@jovi/shared";
import { z } from "zod";
import { t } from "../../i18n";

/** Who gets it: Send to all, Pick techs, Assign directly (a kept tech) or I'll take it. */
export const whoChoices = ["all", "pick", "assign", "self"] as const;
export type Who = (typeof whoChoices)[number];

/** What the owner typed, as typed. Saved on the device until the job is created. */
export const draftSchema = z
  .object({
    /** Made once per draft, so a retry or "Create anyway" never makes a second job. */
    id: z.uuid(),
    phone: z.string(),
    customerName: z.string(),
    /** Optional (B133); default keeps drafts saved before. */
    customerEmail: z.string().default(""),
    street: z.string(),
    aptNote: z.string(),
    jobTypeId: z.uuid().nullable(),
    /** Minutes as picked (B143); null = the job type's length, and keeps drafts saved before. */
    durationMinutes: z.int().nullable().default(null),
    /** Text and number fields as typed; yes/no fields as booleans. */
    customFields: z.record(z.string(), z.union([z.string(), z.boolean()])),
    urgent: z.boolean(),
    /** Dollars as typed, like "150" or "$150.50". */
    price: z.string(),
    leadSource: z.enum(leadSources).nullable(),
    notes: z.string(),
    /** "now", or a time picked in the business time zone. Defaults keep drafts saved before B81. */
    when: z.enum(["now", "scheduled"]).default("now"),
    /** The picked time in UTC; null until one is picked, and cleared by "Now". */
    scheduledAt: z.iso.datetime().nullable().default(null),
    /** "Assign directly" to this tech after Create job (B137); null keeps drafts saved before. */
    assignTo: z.object({ id: z.uuid(), name: z.string() }).nullable().default(null),
    /** The suggestion the street came from (B207); sent only while the street is unchanged. */
    picked: z.object({ placeId: z.string(), street: z.string() }).nullable().default(null),
    /** Who gets it (B79). Left out by drafts saved before: filled in below. */
    who: z.enum(whoChoices).optional(),
  })
  // An older draft comes back as Assign directly when it has a tech, else Send to all.
  .transform((draft) => {
    const who: Who = draft.who ?? (draft.assignTo ? "assign" : "all");
    return { ...draft, who };
  });

export type NewJobDraft = z.infer<typeof draftSchema>;

/** Field path (as in the request body) to a problem: a text key of ours or the API's message. */
export type FieldErrors = Record<string, string>;

/** Our own problems, shown with t(`newJob.problem.<key>`). */
export type FormProblem =
  | "required"
  | "phoneInvalid"
  | "priceInvalid"
  | "numberInvalid"
  | "jobTypeMissing"
  | "scheduledPast"
  | "emailInvalid"
  | "lengthInvalid";

export const emptyDraft = (id: string): NewJobDraft => ({
  id,
  phone: "",
  customerName: "",
  customerEmail: "",
  street: "",
  aptNote: "",
  jobTypeId: null,
  durationMinutes: null,
  customFields: {},
  urgent: false,
  price: "",
  leadSource: null,
  notes: "",
  when: "now",
  scheduledAt: null,
  assignTo: null,
  picked: null,
  who: "all",
});

/** The saved draft as it was, or a new one with a UUIDv7 job id made here (offline create). */
export function startDraft(found: NewJobDraft | null, randomBytes: RandomBytes): NewJobDraft {
  return found ?? emptyDraft(uuidv7({ randomBytes }));
}

const blank = (value: string | boolean | undefined) =>
  value === undefined || (typeof value === "string" && value.trim() === "");

/** True when nothing was typed: no draft to keep. */
export function isBlankDraft(draft: NewJobDraft): boolean {
  const { id: _id, ...rest } = draft;
  return (
    JSON.stringify(rest) === JSON.stringify((({ id: _, ...empty }) => empty)(emptyDraft(draft.id)))
  );
}

/** The E.164 number to look up, once the phone is a full US number; else null. */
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

/** Required custom fields left empty and number fields holding text. */
function customFieldProblems(draft: NewJobDraft, jobType: JobType | undefined) {
  const problems: Record<string, FormProblem> = {};
  for (const field of jobType?.fields ?? []) {
    const value = draft.customFields[field.key];
    const path = `customFields.${field.key}`;
    if (value === undefined || blank(value)) {
      if (field.required) problems[path] = "required";
    } else if (field.type === "number" && !isNumber(value)) problems[path] = "numberInvalid";
  }
  return problems;
}

/** What blocks sending, by field path. Empty: the form may be sent. */
export function formProblems(
  draft: NewJobDraft,
  jobType: JobType | undefined,
  now: Date = new Date(),
): Record<string, FormProblem> {
  const problems: Record<string, FormProblem> = {};
  if (blank(draft.phone)) problems.phone = "required";
  else if (lookupPhone(draft.phone) === null) problems.phone = "phoneInvalid";
  if (!blank(draft.customerEmail) && !customerEmailSchema.safeParse(draft.customerEmail).success)
    problems.customerEmail = "emailInvalid";
  if (blank(draft.street)) problems.address = "required";
  if (draft.jobTypeId === null) problems.jobTypeId = "required";
  // Picked, but not in the loaded list (still loading, failed, or deleted since the draft).
  else if (jobType === undefined) problems.jobTypeId = "jobTypeMissing";
  Object.assign(problems, customFieldProblems(draft, jobType));
  if (priceCents(draft.price) === undefined) problems.quotedPriceCents = "priceInvalid";
  if (
    draft.durationMinutes !== null &&
    !jobLengthMinutesSchema.safeParse(draft.durationMinutes).success
  )
    problems.durationMinutes = "lengthInvalid";
  if (draft.when === "scheduled") {
    if (draft.scheduledAt === null) problems.scheduledAt = "required";
    // Picked earlier, or an old draft: a job can't be booked in the past.
    else if (Date.parse(draft.scheduledAt) <= now.getTime()) problems.scheduledAt = "scheduledPast";
  }
  return problems;
}

/** Another job type starts again from that type's length (design N.1). */
export const withJobType = (draft: NewJobDraft, jobTypeId: string | null): NewJobDraft => ({
  ...draft,
  jobTypeId,
  durationMinutes: jobTypeId === draft.jobTypeId ? draft.durationMinutes : null,
});

/** The job's length in minutes: the one picked, else the job type's. */
export const draftLength = (draft: NewJobDraft, jobType: JobType): number =>
  draft.durationMinutes ?? jobType.durationMinutes;

/** The Length chips in minutes; Other (null) holds any other length. */
export const lengthChoices = [60, 90, 120, 180] as const;

export interface LengthChip {
  /** null: Other. */
  minutes: number | null;
  label: string;
  selected: boolean;
}

/** "1 h", "1 h 30 min", "45 min": the short words on a chip. */
function chipText(minutes: number): string {
  const hours = Math.floor(minutes / 60);
  const rest = minutes % 60;
  if (hours === 0) return t("newJob.length.chipMinutes", { minutes: rest });
  if (rest === 0) return t("newJob.length.chipHours", { hours });
  return t("newJob.length.chipHoursMinutes", { hours, minutes: rest });
}

/** The chip equal to the shown length is selected; a length on no chip shows on Other. */
export function lengthChips(draft: NewJobDraft, jobType: JobType): LengthChip[] {
  const shown = draftLength(draft, jobType);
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

/** A new street keeps the pick only when it is the picked street. */
export const withStreet = (draft: NewJobDraft, street: string): NewJobDraft => ({
  ...draft,
  street,
  picked: street === draft.street ? draft.picked : null,
});

/** Fills the street from an address row; placeId null (the past address row) sends no place. */
export const fillFromPick = (
  draft: NewJobDraft,
  pick: { street: string; placeId: string | null },
): NewJobDraft => ({
  ...draft,
  street: pick.street,
  picked: pick.placeId ? { placeId: pick.placeId, street: pick.street } : null,
});

/** Fills name and address from a known customer, only where nothing was typed. */
export function fillFromCustomer(draft: NewJobDraft, customer: Customer): NewJobDraft {
  return {
    ...withStreet(draft, blank(draft.street) ? (customer.lastAddress ?? "") : draft.street),
    customerName: blank(draft.customerName) ? (customer.name ?? "") : draft.customerName,
  };
}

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
): z.input<typeof createJob.body> {
  const apt = optional(draft.aptNote);
  const street = draft.street.trim();
  const cents = priceCents(draft.price);
  const body: z.input<typeof createJob.body> = {
    id: draft.id,
    businessId: options.businessId,
    // Sent as E.164, so "(555) 123-4567" and "5551234567" are one customer (F1).
    phone: lookupPhone(draft.phone) ?? draft.phone,
    customerName: optional(draft.customerName),
    customerEmail: blank(draft.customerEmail)
      ? undefined
      : customerEmailSchema.parse(draft.customerEmail),
    // The API has one address field; the apt or gate note goes after the street.
    address: apt ? `${street} · ${apt}` : street,
    jobTypeId: options.jobType.id,
    urgent: draft.urgent,
    // "Now" sends no time, even if one was picked before.
    scheduledAt: draft.when === "scheduled" ? (draft.scheduledAt ?? undefined) : undefined,
    quotedPriceCents: cents ?? undefined,
    leadSource: draft.leadSource ?? undefined,
    notes: optional(draft.notes),
    customFields: customFieldValues(draft, options.jobType),
    // Always the shown length, so the job is booked for what the owner saw.
    durationMinutes: draftLength(draft, options.jobType),
    allowOpenJob: options.allowOpenJob ?? false,
    // Only while the street is the picked one; the API looks the place up (B207).
    placeId: draft.picked?.street.trim() === street ? draft.picked.placeId : undefined,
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

export type { LeadSource };
