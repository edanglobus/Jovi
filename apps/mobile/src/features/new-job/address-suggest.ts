// The rows under the New job address field (B82): the customer's last address first, then the
// customer's properties and the API's suggestions. Pure, so it is tested without React.
import type { AddressSuggestion, CustomerProperty } from "@jovi/shared";

export type AddressRow =
  | { kind: "past"; text: string }
  /** One of the customer's properties (B620); label null when it has no name. */
  | { kind: "property"; text: string; label: string | null }
  | ({ kind: "suggestion" } & AddressSuggestion);

/** Fewer typed characters than this: no suggestions are asked (the API refuses them too). */
export const MIN_ADDRESS_CHARS = 3;
const MAX_SUGGESTION_ROWS = 5;

/** The text a suggestion fills in when its full address can't be read. */
export const suggestionText = (s: AddressSuggestion) =>
  s.secondaryText ? `${s.mainText}, ${s.secondaryText}` : s.mainText;

const same = (a: string, b: string) => a.trim().toLowerCase() === b.trim().toLowerCase();

/** The customer's properties to pick from; they show before anything is typed too. */
export const propertyRows = (properties: readonly CustomerProperty[]): AddressRow[] =>
  properties.map(({ label, address }) => ({ kind: "property", text: address, label }));

export function addressRows(input: {
  typed: string;
  lastAddress: string | null;
  /** The ones that fit what is typed. */
  properties: readonly CustomerProperty[];
  suggestions: AddressSuggestion[];
}): AddressRow[] {
  const { lastAddress } = input;
  const saved: AddressRow[] = [
    ...(lastAddress ? [{ kind: "past" as const, text: lastAddress }] : []),
    ...propertyRows(input.properties.filter(({ address }) => !same(address, lastAddress ?? ""))),
  ];
  if (input.typed.trim().length < MIN_ADDRESS_CHARS) return saved;
  const isSaved = (text: string) =>
    saved.some((row) => row.kind !== "suggestion" && same(row.text, text));
  const suggestions = input.suggestions
    .filter((s) => !isSaved(suggestionText(s)))
    .slice(0, MAX_SUGGESTION_ROWS)
    .map((s): AddressRow => ({ kind: "suggestion", ...s }));
  return [...saved, ...suggestions];
}
