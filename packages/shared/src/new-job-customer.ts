// Finding a customer on New job by whatever the caller says first (B858, B859): what to ask for, which of the
// answers show, and the addresses to pick from.
// Spec: agent-os/specs/2026-12-27-1120-new-job-any-order
import type { CustomerListItem, CustomerLookup } from "./contract/customers";
import { oneLine } from "./control-characters";
import { toE164 } from "./phone";

/** Latest customers on the page. */
export const LATEST_CUSTOMERS = 5;
/** Matches under a field. */
const MATCHES_SHOWN = 4;
const LEAST_DIGITS = 4;
const LEAST_LETTERS = 2;
const LEAST_ADDRESS = 6;

export interface TypedCustomer {
  phone: string;
  name: string;
  address: string;
}

export interface CustomerAsk {
  /** `q` of `searchCustomers`. */
  q: string;
  /** The field it came from: the matches show under it. */
  by: "phone" | "name" | "address";
}

const digitsOf = (phone: string) => phone.replace(/\D/g, "");
const lower = (text: string) => oneLine(text).toLowerCase();

/** What to look for; null: a full number (that is a lookup), or too little typed. */
export function customerAsk({ phone, name, address }: TypedCustomer): CustomerAsk | null {
  if (toE164(phone).ok) return null;
  const digits = digitsOf(phone);
  if (digits.length >= LEAST_DIGITS) return { q: digits, by: "phone" };
  const typedName = oneLine(name);
  if (typedName.length >= LEAST_LETTERS) return { q: typedName, by: "name" };
  // The town comes after the comma: it would only find neighbours.
  const street = oneLine(address.split(",")[0] ?? "");
  const isPlace = street.length >= LEAST_ADDRESS && /\d/.test(street) && /[^\d\s]/.test(street);
  return digits === "" && typedName === "" && isPlace ? { q: street, by: "address" } : null;
}

/** Nothing, or less than `customerAsk` looks for: a few digits or one letter. */
export const isTooShortToAsk = ({ phone, name }: Omit<TypedCustomer, "address">): boolean =>
  !toE164(phone).ok && customerAsk({ phone, name, address: "" }) === null;

/** The field that a text in the one search belongs to (B908, B907): a number, a street, else a name. */
export function fieldOfTyped(text: string): "phone" | "address" | "name" {
  if (/^[\d\s()+.-]*$/.test(text)) return "phone";
  return /^\s*\d/.test(text) && oneLine(text).includes(" ") ? "address" : "name";
}

export interface CustomerMatches {
  shown: readonly CustomerListItem[];
  /** How many more there are to find by typing on. */
  more: number;
}

/** The customers to show of one answer: with digits and a name typed, those who fit both. */
export function customerMatches(
  answer: { items: readonly CustomerListItem[]; total: number },
  typed: TypedCustomer,
  by: CustomerAsk["by"],
): CustomerMatches {
  const name = lower(typed.name);
  const hasBoth = by === "phone" && name !== "";
  const items = hasBoth
    ? answer.items.filter((one) => lower(`${one.name ?? ""} ${one.company ?? ""}`).includes(name))
    : answer.items;
  const total = hasBoth ? items.length : answer.total;
  const shown = items.slice(0, MATCHES_SHOWN);
  return { shown, more: Math.max(0, total - shown.length) };
}

/**
 * The address for a customer found by it: their last one when that is what was typed, whole. Else "", so theirs
 * show to pick from: the search looks at every address they have.
 */
export function foundAddress(
  typed: string,
  { lastAddress }: Pick<CustomerListItem, "lastAddress">,
) {
  const street = lower(typed.split(",")[0] ?? "");
  return lastAddress && lower(lastAddress).includes(street) ? lastAddress : "";
}

export interface KnownAddress {
  label: string | null;
  address: string;
  isLast: boolean;
}

/** Every address the business knows of a customer, the last one first, each once. */
export function customerAddresses(
  customer: Pick<CustomerLookup, "lastAddress" | "properties"> | null,
): KnownAddress[] {
  if (!customer) return [];
  const { lastAddress, properties } = customer;
  const same = (address: string) => lower(address) === lower(lastAddress ?? "");
  const label = properties.find(({ address }) => same(address))?.label ?? null;
  return [
    ...(lastAddress ? [{ label, address: lastAddress, isLast: true }] : []),
    ...properties
      .filter(({ address }) => !same(address))
      .map((one) => ({ label: one.label, address: one.address, isLast: false })),
  ];
}
