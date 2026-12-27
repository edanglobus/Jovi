// The New job rules both apps use (B379), moved from the web's drawer (B380). They take plain values,
// not a draft: the two apps' saved drafts name their fields differently.
// Spec: agent-os/specs/2026-12-23-1435-phone-new-job-short
import { businessClock } from "./calendar/calendar";
import type { CustomerLookup } from "./contract/customers";
import type { CustomFieldList, CustomFields } from "./contract/jobs";
import { oneLine } from "./control-characters";
import { customerAddresses } from "./new-job-customer";
import type { FieldDefinition } from "./trade-packs";

/** `scheduled` is Pick a day; the name is older than Later today (B380) and saved in drafts. */
export const whenChoices = ["now", "today", "scheduled"] as const;
export type When = (typeof whenChoices)[number];

/** The business's today, never the browser's or the phone's. */
export const todayIn = (now: Date, timeZone: string): string => businessClock(now, timeZone).day;

const isBlank = (value: string | boolean | null | undefined): boolean =>
  value == null || (typeof value === "string" && oneLine(value) === "");

export interface MoreValues {
  /** Left out by a form that shows Price by itself. */
  price?: string;
  /** null: the business's saved rate, not touched. Left out by a form with no Tax field. */
  tax?: string | null;
  aptNote: string;
  email: string;
  /** null: the job type's own length. */
  durationMinutes: number | null;
  leadSource: string | null;
  urgent: boolean;
}

/** Is something typed in the part under "Add price, email or source"? The type's length is not. */
export const hasMoreValue = (values: MoreValues): boolean =>
  [values.price, values.aptNote, values.email].some((value) => !isBlank(value)) ||
  values.durationMinutes !== null ||
  (values.tax ?? null) !== null ||
  values.leadSource !== null ||
  values.urgent;

/** Request fields that show in that part. */
const MORE_PATHS = [
  "quotedPriceCents",
  "taxBasisPoints",
  "durationMinutes",
  "customerEmail",
  "leadSource",
  "urgent",
];

/** Is one of the problems (by request field) on a field of that part? */
export const hasMoreProblem = (errors: Readonly<Record<string, string>>): boolean =>
  MORE_PATHS.some((path) => errors[path] !== undefined);

/** Shown before More, in the API's order. */
const FIRST_TYPES = 4;

/** The job types on show; the picked one always is. One more than the first few needs no More. */
export function shownJobTypes<T extends { id: string }>(
  types: readonly T[],
  picked: string | null,
  showAll: boolean,
): readonly T[] {
  if (showAll || types.length <= FIRST_TYPES + 1) return types;
  return types.filter((type, index) => index < FIRST_TYPES || type.id === picked);
}

type KnownCustomer = Pick<CustomerLookup, "name" | "lastAddress" | "properties">;

/** The address to fill in by itself; "" with several to pick from: a guess sends the tech to the wrong door. */
const onlyAddress = (customer: KnownCustomer): string =>
  customerAddresses(customer).length > 1 ? "" : (customer.lastAddress ?? "");

/** Name and address with the known customer's, only where nothing was typed. */
export const fillFromCustomer = (
  { name, address }: { name: string; address: string },
  customer: KnownCustomer,
): { name: string; address: string } => ({
  name: isBlank(name) ? (customer.name ?? "") : name,
  address: isBlank(address) ? onlyAddress(customer) : address,
});

/** True while the address is the customer's last one (the "Same as last time" line). */
export const isLastAddress = (
  address: string,
  customer: Pick<CustomerLookup, "lastAddress"> | null,
): boolean => !isBlank(address) && address === customer?.lastAddress;

/** Custom fields as a form holds them: numbers as typed text. */
export type TypedFields = Record<string, string | boolean>;

/** A saved job's fields, to change in a form. */
export const typedFieldsOf = (saved: CustomFieldList): TypedFields =>
  Object.fromEntries(
    saved.map(({ key, value }) => [key, typeof value === "number" ? String(value) : value]),
  );

const isNumberText = (value: string | boolean) =>
  typeof value === "string" && /^-?\d+(\.\d+)?$/.test(value.trim());

/** Required fields left empty and number fields holding text, by request path. */
export function typedFieldProblems(
  typed: TypedFields,
  fields: readonly FieldDefinition[],
): Record<string, "required" | "numberInvalid"> {
  const problems: Record<string, "required" | "numberInvalid"> = {};
  for (const field of fields) {
    const value = typed[field.key];
    const path = `customFields.${field.key}`;
    if (value === undefined || isBlank(value)) {
      if (field.required) problems[path] = "required";
    } else if (field.type === "number" && !isNumberText(value)) problems[path] = "numberInvalid";
  }
  return problems;
}

/** What is sent: only these fields, blanks left out, numbers as numbers. */
export function typedFieldValues(
  typed: TypedFields,
  fields: readonly FieldDefinition[],
): CustomFields {
  const values: CustomFields = {};
  for (const field of fields) {
    const value = typed[field.key];
    if (value === undefined || isBlank(value)) continue;
    if (typeof value !== "string") values[field.key] = value;
    else values[field.key] = field.type === "number" ? Number(value.trim()) : oneLine(value);
  }
  return values;
}
