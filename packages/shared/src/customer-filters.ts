// The filters of the customers list, as both apps hold and say them (B1002). The API finds and counts.
// Spec: agent-os/specs/2027-01-02-0010-customer-filters
import { DEFAULT_LOCALE } from "./constants/locales";
import {
  type CustomerFilterChoices,
  type CustomerFilters,
  type CustomerOrder,
  customerStandings,
  MAX_FILTER_CENTS,
  MAX_FILTER_JOBS,
} from "./contract/customer-filters";
import { dateTimeFormat } from "./format/kept-formats";
import type { TextEntry, TextParams } from "./i18n/translator";
import { type Cents, centsOfText, formatMoney } from "./money";

/** Both apps spread these into their `en.ts`. */
export const customerFilterTexts = {
  "customers.filter.views": "Show customers",
  "customers.filter.title": "Filter customers",
  "customers.filter.open": "Filters",
  "customers.filter.close": "Close filters",
  "customers.filter.show": { one: "Show {count} customer", other: "Show {count} customers" },
  "customers.filter.showNone": "No customer fits",
  "customers.filter.clear": "Clear all",
  "customers.filter.remove": "Remove {name}",
  "customers.filter.all": "All",
  "customers.filter.coming_up": "Coming up",
  "customers.filter.not_paid": "Not paid",
  "customers.filter.lastJob": "Last job",
  "customers.filter.standing": "Where it stands",
  "customers.filter.jobCount": "How many jobs",
  "customers.filter.paidCents": "Paid you",
  "customers.filter.owesCents": "Owes you",
  "customers.filter.jobTypeIds": "What they needed",
  "customers.filter.cities": "City",
  "customers.filter.techIds": "Who did it",
  "customers.filter.you": "You",
  "customers.filter.anyTime": "Any time",
  "customers.filter.any": "Any",
  "customers.filter.anyone": "Anyone",
  "customers.filter.pickDays": "Pick days",
  "customers.filter.this_month": "This month",
  "customers.filter.last_month": "Last month",
  "customers.filter.over_6_months": "Over 6 months ago",
  "customers.filter.over_year": "Over a year ago",
  "customers.filter.from": "From",
  "customers.filter.to": "To",
  "customers.filter.between": "to",
  "customers.filter.wrongNumber": "Enter a number",
  "customers.filter.wrongOrder": "From is more than To",
  "customers.filter.since": "Since {from}",
  "customers.filter.until": "Until {to}",
  "customers.filter.span": "{from} to {to}",
  "customers.filter.orMore": "{from} or more",
  "customers.filter.upTo": "Up to {to}",
  "customers.filter.nothingPaid": "Nothing yet",
  "customers.filter.anyAmount": "Any amount",
  "customers.filter.chip.jobCount": { one: "{range} job", other: "{range} jobs" },
  "customers.filter.chip.paidCents": "{range} paid",
  "customers.filter.chip.nothingPaid": "Nothing paid yet",
  "customers.filter.chip.owesCents": "Owes you: {range}",
  "customers.filter.more": "{first}, {count} more",
  "customers.filter.cityCount": { one: "1 city", other: "{count} cities" },
  "customers.filter.sort": "Sort by",
  "customers.order.last_job": "Latest job",
  "customers.order.last_job_oldest": "Oldest job",
  "customers.order.name": "Name",
  "customers.order.jobs": "Most jobs",
  "customers.order.jobs_fewest": "Fewest jobs",
  "customers.order.paid": "Paid you most",
  "customers.order.paid_least": "Paid you least",
  "customers.order.owes": "Owes you most",
  "customers.filter.yours": "Your filters",
  "customers.filter.keep": "Keep these filters",
  "customers.filter.keepName": "Name",
  "customers.filter.keepHint": "Like Good customers",
  "customers.filter.nothingToPick": "Nothing to pick yet. It comes with your jobs.",
  "customers.filter.choicesFailed": "Job types, cities and techs couldn't load",
  "customers.filter.backToAll": "Back to filters",
  "customers.filter.clearOne": "Clear",
  "customers.filter.keepSave": "Keep",
  "customers.filter.kept": "Kept as {name}",
  "customers.filter.keepFull": "You keep 20 filters already. Use one of their names to change it.",
  "customers.filter.keepFailed": "Not kept. Try again.",
  "customers.filter.noFit": "No customer fits these filters",
  "customers.filter.noFitBody": "Take one off, or clear them all.",
} satisfies Record<string, TextEntry>;

/** Each app's own translator. */
export type CustomerFilterT = (
  key: keyof typeof customerFilterTexts,
  params?: TextParams,
) => string;

export const noCustomerFilters: CustomerFilters = {};
export const DEFAULT_CUSTOMER_ORDER: CustomerOrder = "last_job";

export const isCustomerFiltered = (filters: CustomerFilters): boolean =>
  Object.values(filters).some((part) => part !== undefined);

export type CustomerFilterPart = keyof CustomerFilters;
/** The parts that are a list of picks. */
export type CustomerPickPart = "standing" | "jobTypeIds" | "cities" | "techIds";
/** The parts that are two numbers. */
export type CustomerNumberPart = "jobCount" | "paidCents" | "owesCents";
export type NumberRange = NonNullable<CustomerFilters[CustomerNumberPart]>;

/** With that part changed; undefined takes it out, so the API sees no empty part. */
export function withFilterPart<Part extends CustomerFilterPart>(
  filters: CustomerFilters,
  part: Part,
  value: CustomerFilters[Part] | undefined,
): CustomerFilters {
  const { [part]: _, ...others } = filters;
  return value === undefined ? others : { ...others, [part]: value };
}

export const picksOf = (filters: CustomerFilters, part: CustomerPickPart): readonly string[] =>
  filters[part] ?? [];

/** One more pick, or one less when it was on. */
export function withFilterPick(
  filters: CustomerFilters,
  part: CustomerPickPart,
  pick: string,
): CustomerFilters {
  const now = picksOf(filters, part);
  const next = now.includes(pick) ? now.filter((one) => one !== pick) : [...now, pick];
  return withFilterPart(
    filters,
    part,
    next.length > 0 ? (next as CustomerFilters[typeof part]) : undefined,
  );
}

export const customerPills = ["all", ...customerStandings] as const;
export type CustomerPill = (typeof customerPills)[number];

/** The pill that is on; null while both are asked, which no pill says. */
export function customerPillOf({ standing }: CustomerFilters): CustomerPill | null {
  if (!standing) return "all";
  return standing.length === 1 ? (standing[0] ?? null) : null;
}

export const withCustomerPill = (filters: CustomerFilters, pill: CustomerPill): CustomerFilters =>
  withFilterPart(filters, "standing", pill === "all" ? undefined : [pill]);

/** The two fields as typed: a range, undefined when both are blank, or what is wrong. */
export type TypedRange =
  | { ok: true; range: NumberRange | undefined }
  | { ok: false; problem: "wrongNumber" | "wrongOrder" };

const wholeOfText = (text: string): number | null | undefined => {
  const typed = text.trim();
  if (typed === "") return null;
  return /^\d{1,6}$/.test(typed) ? Number(typed) : undefined;
};

export function readRange(
  part: CustomerNumberPart,
  { from, to }: { from: string; to: string },
): TypedRange {
  const read = part === "jobCount" ? wholeOfText : centsOfText;
  const most = part === "jobCount" ? MAX_FILTER_JOBS : MAX_FILTER_CENTS;
  const ends = [read(from), read(to)];
  if (ends.some((end) => end === undefined || (end !== null && end > most))) {
    return { ok: false, problem: "wrongNumber" };
  }
  const [low, high] = ends as (number | null)[];
  if (typeof low === "number" && typeof high === "number" && low > high) {
    return { ok: false, problem: "wrongOrder" };
  }
  const range = {
    ...(typeof low === "number" && { from: low }),
    ...(typeof high === "number" && { to: high }),
  };
  return { ok: true, range: Object.keys(range).length > 0 ? range : undefined };
}

const moneyWord = (cents: number) =>
  formatMoney(cents as Cents, DEFAULT_LOCALE, "USD", { trimZeroCents: true });
const numberWord = (part: CustomerNumberPart, value: number) =>
  part === "jobCount" ? String(value) : moneyWord(value);

/** What the two fields show for a range. */
export const rangeTexts = (part: CustomerNumberPart, range: NumberRange | undefined) => ({
  from: range?.from === undefined ? "" : numberWord(part, range.from),
  to: range?.to === undefined ? "" : numberWord(part, range.to),
});

/** "2", "2 or more", "Up to $300", "$300 to $3,000", and for the money "Nothing yet". */
export function rangeText(
  part: CustomerNumberPart,
  { from, to }: NumberRange,
  t: CustomerFilterT,
): string {
  const word = (value: number) => numberWord(part, value);
  if (to === undefined && from === 1 && part !== "jobCount") return t("customers.filter.anyAmount");
  if (to === undefined) return t("customers.filter.orMore", { from: word(from ?? 0) });
  if (to === 0 && part === "paidCents") return t("customers.filter.nothingPaid");
  if (!from) return t("customers.filter.upTo", { to: word(to) });
  if (from === to) return word(to);
  return t("customers.filter.span", { from: word(from), to: word(to) });
}

/** Ready ranges of the phone, before the two fields. */
export const READY_RANGES: Record<CustomerNumberPart, readonly NumberRange[]> = {
  jobCount: [{ from: 1, to: 1 }, { from: 2 }, { from: 5 }],
  paidCents: [{ from: 50_000 }, { from: 100_000 }, { to: 0 }],
  owesCents: [{ from: 1 }, { from: 50_000 }],
};

/** "May 1", with the year when it is not this one. */
function dayWord(day: string, today: string): string {
  return dateTimeFormat(DEFAULT_LOCALE, {
    timeZone: "UTC",
    month: "short",
    day: "numeric",
    ...(day.slice(0, 4) !== today.slice(0, 4) && { year: "numeric" }),
  }).format(new Date(`${day}T00:00:00Z`));
}

/** "Last month", "Since May 1", "Until Dec 31, 2025", "May 1 to Jun 3". */
export function lastJobText(
  lastJob: NonNullable<CustomerFilters["lastJob"]>,
  today: string,
  t: CustomerFilterT,
): string {
  if (typeof lastJob === "string") return t(`customers.filter.${lastJob}`);
  const { from, to } = lastJob;
  const word = (day: string) => dayWord(day, today);
  if (from !== undefined && to !== undefined) {
    return from === to
      ? word(from)
      : t("customers.filter.span", { from: word(from), to: word(to) });
  }
  return from === undefined
    ? t("customers.filter.until", { to: word(to ?? today) })
    : t("customers.filter.since", { from: word(from) });
}

export interface FilterWords {
  t: CustomerFilterT;
  /** The business's day. */
  today: string;
  choices: CustomerFilterChoices | undefined;
  /** The caller, who is "You". */
  me: string | null;
}

/** The choices of a part, as both apps list them. One picked before and gone since stays, so it can be taken off. */
export function customerChoices(
  part: CustomerPickPart,
  filters: CustomerFilters,
  { t, choices, me }: FilterWords,
): { value: string; label: string }[] {
  if (part === "standing") {
    return customerStandings.map((value) => ({ value, label: t(`customers.filter.${value}`) }));
  }
  const known =
    part === "cities"
      ? (choices?.cities ?? []).map((city) => ({ value: city, label: city }))
      : (choices?.[part === "techIds" ? "techs" : "jobTypes"] ?? []).map(({ id, name }) => ({
          value: id,
          label: id === me ? t("customers.filter.you") : name,
        }));
  // An id with no name says nothing; a city is its own name.
  if (part !== "cities") return known;
  const gone = picksOf(filters, part).filter((city) => !known.some(({ value }) => value === city));
  return [...known, ...gone.map((city) => ({ value: city, label: city }))];
}

const pickLabels = (part: CustomerPickPart, filters: CustomerFilters, words: FilterWords) => {
  const known = new Map(
    customerChoices(part, filters, words).map(({ value, label }) => [value, label]),
  );
  return picksOf(filters, part).map((value) => ({
    value,
    // Gone from the jobs since it was kept: the name of the list stands in.
    label: known.get(value) ?? words.t(`customers.filter.${part}`),
  }));
};

const NUMBER_PARTS = ["jobCount", "paidCents", "owesCents"] as const;
const isNumberPart = (part: CustomerFilterPart): part is CustomerNumberPart =>
  (NUMBER_PARTS as readonly string[]).includes(part);

/** What a part says on its own line: "Since May 1", "2 or more", "Rekey, 1 more", "Any". */
export function filterPartText(
  part: CustomerFilterPart,
  filters: CustomerFilters,
  words: FilterWords,
): { text: string; isOn: boolean } {
  const { t, today } = words;
  if (filters[part] === undefined) {
    const any = part === "lastJob" ? "anyTime" : part === "techIds" ? "anyone" : ("any" as const);
    return { text: t(`customers.filter.${any}`), isOn: false };
  }
  if (part === "lastJob") {
    return { text: filters.lastJob ? lastJobText(filters.lastJob, today, t) : "", isOn: true };
  }
  if (isNumberPart(part)) return { text: rangeText(part, filters[part] ?? {}, t), isOn: true };
  const labels = pickLabels(part, filters, words);
  const first = labels[0]?.label ?? "";
  if (labels.length === 1) return { text: first, isOn: true };
  return {
    text:
      part === "cities"
        ? t("customers.filter.cityCount", { count: labels.length })
        : t("customers.filter.more", { first, count: labels.length - 1 }),
    isOn: true,
  };
}

export interface CustomerChip {
  id: string;
  label: string;
  /** The filters once it is taken off. */
  without: CustomerFilters;
}

/** One chip for each thing picked that the pills don't say. */
export function customerChips(filters: CustomerFilters, words: FilterWords): CustomerChip[] {
  const { t, today } = words;
  const without = (part: CustomerFilterPart) => withFilterPart(filters, part, undefined);
  const chips: CustomerChip[] = [];
  if (filters.lastJob) {
    chips.push({
      id: "lastJob",
      label: lastJobText(filters.lastJob, today, t),
      without: without("lastJob"),
    });
  }
  for (const part of NUMBER_PARTS) {
    const range = filters[part];
    if (!range) continue;
    const label =
      part === "paidCents" && range.to === 0
        ? t("customers.filter.chip.nothingPaid")
        : t(`customers.filter.chip.${part}`, {
            range: rangeText(part, range, t),
            // "1 or more jobs".
            count: range.to ?? 2,
          });
    chips.push({ id: part, label, without: without(part) });
  }
  const eachOf = (part: CustomerPickPart) =>
    pickLabels(part, filters, words).map(({ value, label }) => ({
      id: `${part} ${value}`,
      label,
      without: withFilterPick(filters, part, value),
    }));
  if (customerPillOf(filters) === null) chips.push(...eachOf("standing"));
  chips.push(...eachOf("jobTypeIds"));
  // Cities can be many: together in one.
  if ((filters.cities?.length ?? 0) > 1) {
    chips.push({
      id: "cities",
      label: filterPartText("cities", filters, words).text,
      without: without("cities"),
    });
  } else chips.push(...eachOf("cities"));
  chips.push(...eachOf("techIds"));
  return chips;
}

/** Of these both the list and a kept mix are made. */
export interface CustomerMix {
  filters: CustomerFilters;
  order: CustomerOrder;
}

const inOrder = (value: unknown): unknown => {
  if (Array.isArray(value)) return [...value].sort();
  if (value === null || typeof value !== "object") return value;
  return Object.entries(value)
    .filter(([, part]) => part !== undefined)
    .sort(([one], [other]) => (one < other ? -1 : 1))
    .map(([key, part]) => [key, inOrder(part)]);
};

/** The same picks, whatever order they were pressed in. */
export const isSameMix = (one: CustomerMix, other: CustomerMix): boolean =>
  one.order === other.order &&
  JSON.stringify(inOrder(one.filters)) === JSON.stringify(inOrder(other.filters));

/** Who owes is the point of the list: its last number is what they owe. */
export const showsOwed = ({ filters, order }: CustomerMix): boolean =>
  order === "owes" || filters.owesCents !== undefined || customerPillOf(filters) === "not_paid";
