// The New job drawer's form as plain data, so its rules are tested without React (F1). The API
// checks everything again; this only keeps a half-filled job from being sent.
// Spec: agent-os/specs/2026-12-23-0017-web-new-job-short. The phone has the same rules in
// apps/mobile/src/features/new-job/form.ts with a bigger draft (picked and kept techs).
import {
  addressWithNote,
  type CallInput,
  type Cents,
  type CustomerListItem,
  type CustomerLookup,
  cleanLines,
  type createJob,
  type FieldProblem,
  fillFromCustomer as fillNameAndAddress,
  formatMoney,
  foundAddress,
  isLastAddress as isLastAddressOf,
  type JobType,
  jobLengthMinutesSchema,
  keepsPick,
  type LeadSource,
  leadSources,
  listPriceCents,
  oneLine,
  sourceOf,
  taxRateOfText,
  toE164,
  typedFieldProblems,
  typedFieldValues,
  uuidv7,
  type When,
  whenChoices,
  withNoAnswers,
} from "@jovi/shared";
import { t } from "../../i18n";
import {
  centsOfText,
  type NewJobCustomer,
  type NewJobSlot,
  phoneText,
  priceRangeText,
} from "../ui";
import { type Who, whoChoices, withTechs, withWho } from "./who";

/** The fields the API can fill from a customer. */
const fillable = ["phone", "customerName", "address"] as const;
type Fillable = (typeof fillable)[number];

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
  /** Tax on top as typed, like "8.25%"; null = the business's saved rate, not touched (B719). */
  tax: string | null;
  /** `scheduled` is Pick a day; the name is older than Later today (B380). */
  when: When;
  /** The picked time in UTC; null until one is picked. */
  scheduledAt: string | null;
  urgent: boolean;
  /** Where the customer found the business; null = not set. */
  leadSource: LeadSource | null;
  /** The owner touched them (B1034), so nothing fills them in by itself. */
  isOwnPrice: boolean;
  isOwnSource: boolean;
  /** For the tech. */
  notes: string;
  /** The suggestion the address came from (B207); sent only while the address starts with it. */
  picked: { placeId: string; address: string } | null;
  who: Who;
  /** The tech who gets it, for `one`. */
  techId: string | null;
  /** The techs who get the offer, for `few` (B859). */
  techIds: readonly string[];
  /** Which fields hold what the API gave: they go when it refuses the customer (B700). Never a copy of the text. */
  filled: readonly Fillable[];
}

const isRecord = (value: unknown): value is Record<string, unknown> =>
  typeof value === "object" && value !== null && !Array.isArray(value);
const isText = (value: unknown): value is string => typeof value === "string";
const isTextOrNull = (value: unknown) => value === null || isText(value);

/** Fields added after the first drafts (B272, B366, B380, B700, B859, B1034): a draft saved before them reads as these. */
const laterFields = {
  durationMinutes: null,
  tax: null,
  aptNote: "",
  urgent: false,
  leadSource: null,
  isOwnPrice: false,
  isOwnSource: false,
  notes: "",
  techId: null,
  techIds: [],
  filled: [],
} satisfies Partial<NewJobDraft>;

/** A draft read back from the tab, or null when it no longer has the draft's shape. */
export function asDraft(value: unknown): NewJobDraft | null {
  if (!isRecord(value)) return null;
  const draft: Record<string, unknown> = { ...laterFields, ...value };
  const { customFields, picked, durationMinutes, leadSource, filled, techIds } = draft;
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
    isTextOrNull(draft.tax) &&
    [draft.urgent, draft.isOwnPrice, draft.isOwnSource].every((one) => typeof one === "boolean") &&
    (leadSource === null || leadSources.includes(leadSource as LeadSource)) &&
    (durationMinutes === null || typeof durationMinutes === "number") &&
    whenChoices.includes(draft.when as When) &&
    whoChoices.includes(draft.who as Who) &&
    Array.isArray(techIds) &&
    techIds.every(isText) &&
    Array.isArray(filled) &&
    filled.every((one) => fillable.includes(one)) &&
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
  | "taxInvalid"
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

/** "$1,250.50" -> 125050 cents; blank -> null; not money -> undefined. */
const priceCents = (price: string): number | null | undefined => centsOfText(price);

function priceProblems({ price, tax }: NewJobDraft): Record<string, FormProblem> {
  const problems: Record<string, FormProblem> = {};
  if (priceCents(price) === undefined) problems.quotedPriceCents = "priceInvalid";
  if (taxRateOfText(tax ?? "") === undefined) problems.taxBasisPoints = "taxInvalid";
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
  Object.assign(problems, typedFieldProblems(draft.customFields, jobType?.fields ?? []));
  Object.assign(problems, priceProblems(draft));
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

/** "$150" */
const moneyOf = (cents: number): string =>
  formatMoney(cents as Cents, undefined, undefined, { trimZeroCents: true });

/** What was typed, as an amount: "200" is "$200". Anything else stays as typed. */
export function tidyPrice(price: string): string {
  const cents = centsOfText(price);
  return typeof cents === "number" ? moneyOf(cents) : price;
}

/** The draft as New job's one page shows and sends it (B1034): with the price and the source it filled in by itself. */
export function withShown(
  draft: NewJobDraft,
  { jobType, customer }: { jobType: JobType | undefined; customer: CustomerLookup | null },
): NewJobDraft {
  const own = listPriceCents(jobType);
  return {
    ...draft,
    price: draft.price !== "" || draft.isOwnPrice || own === null ? draft.price : moneyOf(own),
    leadSource: sourceOf({ source: draft.leadSource, isOwnSource: draft.isOwnSource }, customer),
  };
}

/** There a yes or no is a switch: one that must be answered starts on No. */
export const withPickedType = (draft: NewJobDraft, jobType: JobType | undefined): NewJobDraft =>
  jobType ? { ...draft, customFields: withNoAnswers(draft.customFields, jobType.fields) } : draft;

/** The job's length in minutes: the one picked, else the job type's. */
export const draftLength = (draft: NewJobDraft, jobType: JobType): number =>
  draft.durationMinutes ?? jobType.durationMinutes;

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

/** A typed address keeps the pick while it starts with the picked text, e.g. with ", Apt 4" added (B991). */
export const withAddress = (draft: NewJobDraft, address: string): NewJobDraft => ({
  ...draft,
  address,
  picked: draft.picked && keepsPick(draft.picked.address, address) ? draft.picked : null,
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
  const { name, address } = fillNameAndAddress(
    { name: draft.customerName, address: draft.address },
    customer,
  );
  const next = { ...withAddress(draft, address), customerName: name };
  const filled = fillable.filter((key) => next[key] !== draft[key] || draft.filled.includes(key));
  return { ...next, filled };
}

/** After a change by the person: what they typed is theirs, one of the customer's own addresses is not. */
export function withFilled(
  from: NewJobDraft,
  to: NewJobDraft,
  customer: CustomerLookup | null,
): NewJobDraft {
  const filled = fillable.filter((key) =>
    from[key] === to[key]
      ? from.filled.includes(key)
      : key === "address" && isCustomersAddress(to, customer),
  );
  return { ...to, filled };
}

/** The customer may no longer be seen: what the API gave goes, what the person typed stays (B700). */
export function withoutFilled(draft: NewJobDraft): NewJobDraft {
  const emptied = Object.fromEntries(draft.filled.map((key) => [key, ""]));
  const next: NewJobDraft = { ...draft, ...emptied, filled: [] };
  return withAddress(next, next.address);
}

/** What is said about one customer: a gate code must never reach another customer's job. */
export type Said = Pick<NewJobDraft, "notes" | "email">;
export const NOTHING_SAID: Said = { notes: "", email: "" };

/** The customer goes: what the API gave of them, the apt note of their address, and what was said since. */
export const withoutCustomer = (draft: NewJobDraft, before: Said): NewJobDraft => ({
  ...withoutFilled(draft),
  ...(draft.filled.includes("address") && { aptNote: "" }),
  ...before,
  phone: "",
  customerName: "",
});

/** Another whole number typed over a saved customer's: nothing of the first one's goes along, and it is another job. */
export const withOtherNumber = (draft: NewJobDraft, phone: string, before: Said): NewJobDraft => ({
  ...withoutCustomer(draft, before),
  id: uuidv7(),
  phone,
  customerName: draft.filled.includes("customerName") ? "" : draft.customerName,
});

/**
 * The last whole number typed or picked: with half of it deleted, the note and the filled address are still that
 * customer's. "": a kept draft with only half; null: nobody yet.
 */
export const aboutPhone = ({ phone, filled }: NewJobDraft): string | null =>
  lookupPhone(phone) ?? (filled.length > 0 ? "" : null);

/**
 * A customer pressed on the form (B859): their number brings the rest. An address typed by hand stays, unless
 * they were found by it. After another customer (`about`, the last whole number) it is another job: a new id.
 */
export function withFound(
  draft: NewJobDraft,
  found: Pick<CustomerListItem, "phone" | "name" | "lastAddress">,
  options: { about: string | null; before: Said; isByAddress: boolean },
): NewJobDraft {
  const { about, before, isByAddress } = options;
  const isOther = about !== null && about !== found.phone;
  const own = isOther ? withoutCustomer(draft, before) : draft;
  const address = isByAddress ? foundAddress(draft.address, found) : null;
  return {
    ...(address === null ? own : withAddress(own, address)),
    id: isOther ? uuidv7() : own.id,
    phone: phoneText(found.phone),
    // What was typed there was only to find them.
    customerName: found.name ?? "",
    filled: fillable.filter(
      (key) => key !== "address" || address || own.filled.includes("address"),
    ),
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
  isOwnPrice: false,
  leadSource: null,
  isOwnSource: false,
  filled: fillable,
  tax: null,
});

/**
 * New job from a calendar slot (B536): its time and tech replace the draft's, all else stays. The
 * caller's own column is Me, since the techs never list them.
 */
export function withSlot(
  draft: NewJobDraft,
  slot: NewJobSlot,
  caller: { userId: string; canAccept: boolean },
): NewJobDraft {
  const next = { ...draft, when: "scheduled", scheduledAt: slot.scheduledAt } as const;
  const isOwn = slot.techId === caller.userId;
  if (slot.techId !== null && !isOwn) return { ...next, ...withTechs([slot.techId]) };
  if (isOwn && caller.canAccept) return { ...next, ...withWho("me") };
  // No tech: a kept one goes, a kept Decide later stays.
  return { ...next, ...withWho(draft.who === "none" ? "none" : "free") };
}

/** True while the address is the customer's last one (the "Same as last time" line). */
export const isLastAddress = (draft: NewJobDraft, customer: CustomerLookup | null): boolean =>
  isLastAddressOf(draft.address, customer);

const isCustomersAddress = (draft: NewJobDraft, customer: CustomerLookup | null): boolean =>
  isLastAddress(draft, customer) ||
  (customer?.properties.some(({ address }) => address === draft.address) ?? false);

/** Picked from the list, or one the customer has: nothing to suggest for it. */
export const isKnownAddress = (draft: NewJobDraft, customer: CustomerLookup | null): boolean =>
  draft.picked !== null || isCustomersAddress(draft, customer);

/** Under the phone: "4 past jobs, last $185", the count alone, or "New customer". */
export function foundLine({ pastJobCount, lastJobAmountCents }: CustomerLookup): string {
  if (pastJobCount === 0) return t("newJob.found.new");
  const jobs = t("newJob.found.jobs", { count: pastJobCount });
  if (lastJobAmountCents === null) return jobs;
  const amount = formatMoney(lastJobAmountCents as Cents, undefined, undefined, {
    trimZeroCents: true,
  });
  return t("newJob.found.last", { jobs, amount });
}

/** "$95 to $185" for the line under Price, when the job type has a range; else "". */
export function usualPrice(jobType: JobType | undefined): string {
  if (!jobType || jobType.priceMinCents === null || jobType.priceMaxCents === null) return "";
  return priceRangeText(jobType.priceMinCents, jobType.priceMaxCents);
}

const optional = (value: string) => (blank(value) ? undefined : value.trim());

/** The rate the job is made with: the shown one. Emptied is "no tax" (0); undefined: not known. */
const draftRate = ({ tax }: NewJobDraft, savedRate: number | null): number | undefined =>
  tax === null ? (savedRate ?? undefined) : (taxRateOfText(tax) ?? 0);

/** The Create job body. Call after formProblems is empty. */
export function toCreateBody(
  draft: NewJobDraft,
  options: {
    businessId: string;
    jobType: JobType;
    allowOpenJob?: boolean;
    savedRate?: number | null;
  },
): CallInput<typeof createJob>["body"] {
  // A paste may have a tab or line break the person can't see; the API refuses it (B524).
  const address = oneLine(draft.address);
  const body: CallInput<typeof createJob>["body"] = {
    id: draft.id,
    businessId: options.businessId,
    // Sent as E.164, so "718-555-0142" and "7185550142" are one customer (F1).
    phone: lookupPhone(draft.phone) ?? draft.phone,
    customerName: optional(oneLine(draft.customerName)),
    customerEmail: optional(draft.email),
    address: addressWithNote(address, oneLine(draft.aptNote)),
    jobTypeId: options.jobType.id,
    // "Now" sends no time, even if one was picked before.
    scheduledAt: draft.when !== "now" ? (draft.scheduledAt ?? undefined) : undefined,
    quotedPriceCents: priceCents(draft.price) ?? undefined,
    taxBasisPoints: draftRate(draft, options.savedRate ?? null),
    urgent: draft.urgent,
    leadSource: draft.leadSource ?? undefined,
    notes: optional(cleanLines(draft.notes)),
    customFields: typedFieldValues(draft.customFields, options.jobType.fields),
    // Always the shown length, so the job is booked for what the owner saw.
    durationMinutes: draftLength(draft, options.jobType),
    allowOpenJob: options.allowOpenJob ?? false,
    placeId:
      draft.picked && keepsPick(oneLine(draft.picked.address), address)
        ? draft.picked.placeId
        : undefined,
  };
  // Leave out what was not typed, so the body is what the owner gave.
  return Object.fromEntries(
    Object.entries(body).filter(([, value]) => value !== undefined),
  ) as typeof body;
}

/** Draft fields whose problem has another request field. */
const PATHS: Partial<Record<keyof NewJobDraft, string>> = {
  price: "quotedPriceCents",
  tax: "taxBasisPoints",
  email: "customerEmail",
  when: "scheduledAt",
};

/** The request fields a change of the draft touched. */
export const changedPaths = (from: NewJobDraft, to: NewJobDraft): string[] => [
  ...(Object.keys(to) as (keyof NewJobDraft)[])
    .filter((key) => from[key] !== to[key])
    .map((key) => PATHS[key] ?? key),
  ...Object.keys(to.customFields)
    .filter((key) => from.customFields[key] !== to.customFields[key])
    .map((key) => `customFields.${key}`),
];

/** What closing New job takes away: false when nothing was said yet. Who and when come with an opening too. */
export const hasTyped = (from: NewJobDraft, to: NewJobDraft): boolean =>
  changedPaths(from, to).some(
    (path) => !["id", "filled", "picked", "techIds", "isOwnPrice", "isOwnSource"].includes(path),
  );

/** The API's 400 details, one message per field path (the first one wins). */
export function fieldErrorsFrom(details: readonly FieldProblem[] | undefined): FieldErrors {
  const errors: FieldErrors = {};
  for (const problem of details ?? []) errors[problem.path] ??= problem.message;
  return errors;
}
