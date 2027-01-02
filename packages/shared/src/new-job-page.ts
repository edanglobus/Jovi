// What New job's one page shows (B1033, B1034), the same on the phone and the web: the job types on it, the questions
// of the picked one, and what it fills in by itself. The words are each app's own.
// Spec: agent-os/specs/2027-01-02-0945-new-job-and-who-goes
import type { CustomerLookup } from "./contract/customers";
import type { JobType, LeadSource } from "./contract/jobs";
import type { TypedFields } from "./new-job";
import type { FieldDefinition } from "./trade-packs";

/** One more than these needs no More. */
const TYPES_ON_PAGE = 5;

/** The first five; one picked from the whole list stands first, and there are still five. */
export function jobTypesOnPage<T extends { id: string }>(
  types: readonly T[],
  picked: string | null,
): { shown: readonly T[]; hasMore: boolean } {
  if (types.length <= TYPES_ON_PAGE + 1) return { shown: types, hasMore: false };
  const first = types.slice(0, TYPES_ON_PAGE);
  const own = types.slice(TYPES_ON_PAGE).find(({ id }) => id === picked);
  return { shown: own ? [own, ...first.slice(0, -1)] : first, hasMore: true };
}

const US_DIGITS = 10;

/** How many digits a US number still needs; null: it is long enough, from abroad, or empty. */
export function missingDigits(phone: string): number | null {
  if (phone.trim().startsWith("+")) return null;
  const digits = phone.replace(/\D/g, "").replace(/^1/, "");
  const missing = US_DIGITS - digits.length;
  return digits.length > 0 && missing > 0 ? missing : null;
}

/** Make, model and year are one thing to the person who says them. */
const CAR_PARTS = ["make", "model", "year"] as const;
export type CarPart = (typeof CAR_PARTS)[number];
export type CarField = { part: CarPart; field: FieldDefinition };

const carPart = ({ key, type }: FieldDefinition): CarPart | null =>
  type === "text" || type === "number"
    ? (CAR_PARTS.find((part) => key === part || key.endsWith(`_${part}`)) ?? null)
    : null;

/** The questions of a job type: the car in one row, when it is asked for, and the others. */
export function questionParts(fields: readonly FieldDefinition[]): {
  car: readonly CarField[];
  others: readonly FieldDefinition[];
} {
  const car = CAR_PARTS.flatMap((part) => {
    const field = fields.find((one) => carPart(one) === part);
    return field ? [{ part, field }] : [];
  });
  // A "Make" alone may be anything: a lock, a boiler.
  if (!car.some(({ part }) => part === "make") || !car.some(({ part }) => part === "model")) {
    return { car: [], others: fields };
  }
  return { car, others: fields.filter((field) => !car.some((one) => one.field === field)) };
}

/** "Honda Civic 2019", in the order it is said; "" with nothing typed. */
export const carWords = (car: readonly CarField[], typed: TypedFields): string =>
  car
    .map(({ field }) => typed[field.key])
    .filter((value): value is string => typeof value === "string" && value.trim() !== "")
    .map((value) => value.trim())
    .join(" ");

/** A switch shows No before it is touched, so a question that must be answered is answered No. */
export const withNoAnswers = (
  typed: TypedFields,
  fields: readonly FieldDefinition[],
): TypedFields =>
  fields.some(({ key, type, required }) => type === "boolean" && required && !(key in typed))
    ? {
        ...Object.fromEntries(
          fields
            .filter(({ type, required }) => type === "boolean" && required)
            .map(({ key }) => [key, false]),
        ),
        ...typed,
      }
    : typed;

/** The job type's price when it has one; with a range the owner says it. */
export const listPriceCents = (
  jobType: Pick<JobType, "priceMinCents" | "priceMaxCents"> | undefined,
): number | null =>
  jobType && jobType.priceMinCents !== null && jobType.priceMinCents === jobType.priceMaxCents
    ? jobType.priceMinCents
    : null;

/** Where they came from: what the owner picked, else "came back" for someone with past jobs. */
export const sourceOf = (
  { source, isOwnSource }: { source: LeadSource | null; isOwnSource: boolean },
  customer: Pick<CustomerLookup, "pastJobCount"> | null,
): LeadSource | null =>
  source ?? (!isOwnSource && customer !== null && customer.pastJobCount > 0 ? "repeat" : null);
