// The New job form as plain data, so the rules the screen shows are tested without React (F1).
// The API checks everything again; this only keeps a half-filled job from being sent.
import {
  addressWithNote,
  type Cents,
  type Customer,
  type CustomerLookup,
  centsOfText,
  cleanLines,
  type createJob,
  customerEmailSchema,
  type FieldProblem,
  fillFromCustomer as fillNameAndAddress,
  formatMoney,
  hasMoreProblem,
  hasMoreValue,
  isLastAddress,
  type JobType,
  jobLengthMinutesSchema,
  keepsPick,
  type LeadSource,
  leadSources,
  listPriceCents,
  oneLine,
  type RandomBytes,
  sourceOf,
  taxRateOfText,
  taxRateText,
  toE164,
  typedFieldProblems,
  typedFieldValues,
  uuidv7,
  whenChoices,
  withNoAnswers,
} from "@jovi/shared";
import { z } from "zod";
import { t } from "../../i18n";
import { type LengthChip, lengthChipsFor } from "../job-time";

/** Who gets it: Everyone free, a few techs, one tech, Me, Decide later. The names are saved in drafts. */
export const whoChoices = ["all", "pick", "assign", "self", "none"] as const;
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
    /** The price was typed or emptied by hand, so the job type's own price stays away (B1033). */
    isOwnPrice: z.boolean().default(false),
    /** Tax in percent as typed (B720); null: not touched, the business's saved rate shows. */
    tax: z.string().nullable().default(null),
    leadSource: z.enum(leadSources).nullable(),
    /** The source was picked or cleared by hand, so "Came back" stays away (B1033). */
    isOwnSource: z.boolean().default(false),
    notes: z.string(),
    /** `scheduled` is Pick a day. Defaults keep drafts saved before B81. */
    when: z.enum(whenChoices).default("now"),
    /** The picked time in UTC; null until one is picked, and cleared by "Now". */
    scheduledAt: z.iso.datetime().nullable().default(null),
    /** One tech: who gets it after Create job (B137); null keeps drafts saved before. */
    assignTo: z.object({ id: z.uuid(), name: z.string() }).nullable().default(null),
    /** A few techs (B858): who gets the offer. */
    offerTo: z.array(z.object({ id: z.uuid(), name: z.string() })).default([]),
    /** The suggestion the street came from (B207); sent only while the street starts with it. */
    picked: z.object({ placeId: z.string(), street: z.string() }).nullable().default(null),
    /** The number the job was last sent for (B379): it may be made, even with no answer. */
    sentFor: z.string().nullable().default(null),
    /** Add a job only (B436): the business picked in the form, as one draft is for all of them. */
    businessId: z.uuid().nullable().default(null),
    /** The zone the time was picked in, so its clock stays the same for another business. */
    pickedZone: z.string().nullable().default(null),
    /** The job last sent with no answer yet: it may be saved. */
    sent: z.object({ jobId: z.uuid(), businessId: z.uuid() }).nullable().default(null),
    /** The picked business turned the tech off: no other one is named by itself, also once reopened. */
    refused: z.boolean().default(false),
    /** Who gets it (B79). Left out by drafts saved before: filled in below. */
    who: z.enum(whoChoices).optional(),
  })
  // An older draft comes back as one tech when it has a tech, else Everyone free.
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
  | "taxInvalid"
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
  isOwnPrice: false,
  tax: null,
  leadSource: null,
  isOwnSource: false,
  notes: "",
  when: "now",
  scheduledAt: null,
  assignTo: null,
  offerTo: [],
  picked: null,
  sentFor: null,
  businessId: null,
  pickedZone: null,
  sent: null,
  refused: false,
  who: "all",
});

/** The saved draft as it was, or a new one with a UUIDv7 job id made here (offline create). */
export function startDraft(found: NewJobDraft | null, randomBytes: RandomBytes): NewJobDraft {
  return found ?? emptyDraft(uuidv7({ randomBytes }));
}

const blank = (value: string | boolean | undefined) =>
  value === undefined || (typeof value === "string" && oneLine(value) === "");

/** True when nothing was typed: no draft to keep. A picked business alone is not typed. */
export function isBlankDraft(draft: NewJobDraft): boolean {
  const typed = {
    ...draft,
    businessId: null,
    pickedZone: null,
    refused: false,
    isOwnPrice: false,
    isOwnSource: false,
  };
  return JSON.stringify(typed) === JSON.stringify(emptyDraft(draft.id));
}

/** The E.164 number to look up, once the phone is a full US number; else null. */
export function lookupPhone(phone: string): string | null {
  const parsed = toE164(phone);
  return parsed.ok ? parsed.value : null;
}

function phoneProblem(phone: string): FormProblem | null {
  if (blank(phone)) return "required";
  return lookupPhone(phone) === null ? "phoneInvalid" : null;
}

function priceProblems({ price, tax }: NewJobDraft): Record<string, FormProblem> {
  return {
    ...(centsOfText(price) === undefined && { quotedPriceCents: "priceInvalid" as const }),
    ...(taxRateOfText(tax ?? "") === undefined && { taxBasisPoints: "taxInvalid" as const }),
  };
}

/** The draft as it is sent: with the saved rate that shows, unless another was typed. */
export const withSavedRate = (draft: NewJobDraft, saved: number | null): NewJobDraft =>
  draft.tax === null && saved !== null ? { ...draft, tax: taxRateText(saved) } : draft;

/** The price that shows: the one typed, else the job type's when it has one price. */
export function shownPrice(draft: NewJobDraft, jobType: JobType | undefined): string {
  const own = listPriceCents(jobType);
  return draft.price !== "" || draft.isOwnPrice || own === null ? draft.price : moneyOf(own);
}

/** The draft as New job's one page shows it: with the price and the source it filled in by itself. */
export const withShown = (
  draft: NewJobDraft,
  { jobType, customer }: { jobType: JobType | undefined; customer: CustomerLookup | null },
): NewJobDraft => ({
  ...draft,
  price: shownPrice(draft, jobType),
  leadSource: sourceOf({ source: draft.leadSource, isOwnSource: draft.isOwnSource }, customer),
});

/** What blocks sending, by field path. Empty: the form may be sent. */
export function formProblems(
  draft: NewJobDraft,
  jobType: JobType | undefined,
  now: Date = new Date(),
): Record<string, FormProblem> {
  const problems: Record<string, FormProblem> = {};
  const phone = phoneProblem(draft.phone);
  if (phone) problems.phone = phone;
  if (!blank(draft.customerEmail) && !customerEmailSchema.safeParse(draft.customerEmail).success)
    problems.customerEmail = "emailInvalid";
  if (blank(draft.street)) problems.address = "required";
  if (draft.jobTypeId === null) problems.jobTypeId = "required";
  // Picked, but not in the loaded list (still loading, failed, or deleted since the draft).
  else if (jobType === undefined) problems.jobTypeId = "jobTypeMissing";
  Object.assign(problems, typedFieldProblems(draft.customFields, jobType?.fields ?? []));
  Object.assign(problems, priceProblems(draft));
  if (
    draft.durationMinutes !== null &&
    !jobLengthMinutesSchema.safeParse(draft.durationMinutes).success
  )
    problems.durationMinutes = "lengthInvalid";
  if (draft.when !== "now") {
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

/** The same in the new look, where a yes or no is a switch: one that must be answered starts on No. */
export const withPickedType = (draft: NewJobDraft, jobType: JobType | undefined): NewJobDraft =>
  jobType ? { ...draft, customFields: withNoAnswers(draft.customFields, jobType.fields) } : draft;

/** The job's length in minutes: the one picked, else the job type's. */
export const draftLength = (draft: NewJobDraft, jobType: JobType): number =>
  draft.durationMinutes ?? jobType.durationMinutes;

/** The Length chips for the shown length (job-time, shared with Edit job, B273). */
export const lengthChips = (draft: NewJobDraft, jobType: JobType): LengthChip[] =>
  lengthChipsFor(draftLength(draft, jobType));

/** A new street keeps the pick while it starts with the picked one, e.g. with ", Apt 4" added (B991). */
export const withStreet = (draft: NewJobDraft, street: string): NewJobDraft => ({
  ...draft,
  street,
  picked: draft.picked && keepsPick(draft.picked.street, street) ? draft.picked : null,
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
  const { name, address } = fillNameAndAddress(
    { name: draft.customerName, address: draft.street },
    customer,
  );
  return { ...withStreet(draft, address), customerName: name };
}

/** Is it their last address, or one of their properties (B620)? */
const isTheirs = (street: string, customer: Customer): boolean =>
  isLastAddress(street, customer) || customer.properties.some(({ address }) => address === street);

/** Takes out the customer's name, and their address with the apt note that belongs to it. */
export const withoutCustomer = (draft: NewJobDraft, customer: Customer): NewJobDraft => ({
  ...(isTheirs(draft.street, customer) ? { ...withStreet(draft, ""), aptNote: "" } : draft),
  customerName: draft.customerName === customer.name ? "" : draft.customerName,
});

/** What is said about one customer: a gate code must never reach another customer's job. */
export type Said = Pick<NewJobDraft, "notes" | "customerEmail">;
export const NOTHING_SAID: Said = { notes: "", customerEmail: "" };

/** Remembers whom the job is being sent for; see `withPhone`. */
export const markSent = (draft: NewJobDraft): NewJobDraft => ({
  ...draft,
  sentFor: lookupPhone(draft.phone),
});

/**
 * Another customer's full number: what the last known one filled in goes, and a job already sent gets a
 * new id, or the API would answer with the first customer's job. Half a number changes nothing yet.
 */
export function withPhone(
  draft: NewJobDraft,
  phone: string,
  options: { known: Customer | null; randomBytes: RandomBytes },
): NewJobDraft {
  const { known, randomBytes } = options;
  const next = { ...draft, phone };
  const number = lookupPhone(phone);
  if (number === null) return next;
  const own = known && known.phone !== number ? withoutCustomer(next, known) : next;
  return own.sentFor === null || own.sentFor === number
    ? own
    : { ...own, id: uuidv7({ randomBytes }), sentFor: null };
}

/**
 * Is something typed in the part under one link? New job shows Price by itself; a tech's Add a job
 * (`isOwn`) has it in that part.
 */
export const hasMore = ({ price, ...draft }: NewJobDraft, isOwn = false): boolean =>
  hasMoreValue({ ...draft, email: draft.customerEmail, ...(isOwn && { price }) });

/** Open when it was pressed open; before any press, only with something typed in it. */
export const isMoreOpen = (pressed: boolean | null, draft: NewJobDraft, isOwn = false): boolean =>
  pressed ?? hasMore(draft, isOwn);

/** The next `pressed`, from the draft before an edit: emptying its last field must not close the part. */
export const moreAfterEdit = (
  pressed: boolean | null,
  before: NewJobDraft,
  isOwn = false,
): boolean | null => (isMoreOpen(pressed, before, isOwn) ? true : pressed);

/** The next `pressed` after a refused send: a problem in the part opens it. */
export function moreAfterProblems(
  pressed: boolean | null,
  { quotedPriceCents, ...errors }: FieldErrors,
  isOwn = false,
): boolean | null {
  const isPriceInPart = isOwn && quotedPriceCents !== undefined;
  return isPriceInPart || hasMoreProblem(errors) ? true : pressed;
}

/** The link of the closed part; after Hide it says there is something in it. */
export const moreLabel = (draft: NewJobDraft, isOwn = false): string => {
  if (hasMore(draft, isOwn)) return t(isOwn ? "addJob.more.show" : "newJob.more.show");
  return t(isOwn ? "addJob.more.add" : "newJob.more.add");
};

/** "$150" */
const moneyOf = (cents: number): string =>
  formatMoney(cents as Cents, undefined, undefined, { trimZeroCents: true });

/** What was typed, as an amount: "200" is "$200". Anything else stays as typed. */
export function tidyPrice(price: string): string {
  const cents = centsOfText(price);
  return typeof cents === "number" ? moneyOf(cents) : price;
}

/** "$120 to $220", "$150" for one price, or "" when the job type has no range. */
function priceRange(
  jobType: JobType | undefined,
  key: "newJob.price.usual" | "newJob.price.range",
) {
  if (!jobType || jobType.priceMinCents === null || jobType.priceMaxCents === null) return "";
  const [min, max] = [moneyOf(jobType.priceMinCents), moneyOf(jobType.priceMaxCents)];
  if (min === max) return key === "newJob.price.usual" ? t("newJob.price.usualOne", { min }) : min;
  return t(key, { min, max });
}

/** "Usually $120 to $220", said with Price. */
export const usualPrice = (jobType: JobType | undefined): string =>
  priceRange(jobType, "newJob.price.usual");

/** "$120 to $220", under a type in the list of them all. */
export const typePrice = (jobType: JobType): string => priceRange(jobType, "newJob.price.range");

const optional = (value: string) => (blank(value) ? undefined : value.trim());

/** The Create job body. Call after formProblems is empty. */
export function toCreateBody(
  draft: NewJobDraft,
  options: { businessId: string; jobType: JobType; allowOpenJob?: boolean },
): z.input<typeof createJob.body> {
  // A paste may have a tab or line break the person can't see; the API refuses it (B524).
  const street = oneLine(draft.street);
  const cents = centsOfText(draft.price);
  const body: z.input<typeof createJob.body> = {
    id: draft.id,
    businessId: options.businessId,
    // Sent as E.164, so "555-123-4567" and "5551234567" are one customer (F1).
    phone: lookupPhone(draft.phone) ?? draft.phone,
    customerName: optional(oneLine(draft.customerName)),
    customerEmail: blank(draft.customerEmail)
      ? undefined
      : customerEmailSchema.parse(draft.customerEmail),
    address: addressWithNote(street, oneLine(draft.aptNote)),
    jobTypeId: options.jobType.id,
    urgent: draft.urgent,
    // "Now" sends no time, even if one was picked before.
    scheduledAt: draft.when !== "now" ? (draft.scheduledAt ?? undefined) : undefined,
    quotedPriceCents: cents ?? undefined,
    // Emptied is "no tax"; not known here is left out.
    taxBasisPoints: draft.tax === null ? undefined : (taxRateOfText(draft.tax) ?? 0),
    leadSource: draft.leadSource ?? undefined,
    notes: optional(cleanLines(draft.notes)),
    customFields: typedFieldValues(draft.customFields, options.jobType.fields),
    // Always the shown length, so the job is booked for what the owner saw.
    durationMinutes: draftLength(draft, options.jobType),
    allowOpenJob: options.allowOpenJob ?? false,
    // Only while the street starts with the picked one; the API looks the place up (B207).
    placeId:
      draft.picked && keepsPick(oneLine(draft.picked.street), street)
        ? draft.picked.placeId
        : undefined,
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
