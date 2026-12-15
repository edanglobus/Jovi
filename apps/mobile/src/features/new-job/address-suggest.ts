// The rows under the New job address field (B82): the customer's last address first, then the
// API's suggestions. Pure, so it is tested without React.
import type { AddressSuggestion } from "@jovi/shared";

export type AddressRow =
  | { kind: "past"; text: string }
  | ({ kind: "suggestion" } & AddressSuggestion);

/** Fewer typed characters than this: no suggestions are asked (the API refuses them too). */
export const MIN_ADDRESS_CHARS = 3;
const MAX_SUGGESTION_ROWS = 5;

/** The text a suggestion fills in when its full address can't be read. */
export const suggestionText = (s: AddressSuggestion) =>
  s.secondaryText ? `${s.mainText}, ${s.secondaryText}` : s.mainText;

const same = (a: string, b: string) => a.trim().toLowerCase() === b.trim().toLowerCase();

export function addressRows(input: {
  typed: string;
  lastAddress: string | null;
  suggestions: AddressSuggestion[];
}): AddressRow[] {
  const { lastAddress } = input;
  const past: AddressRow[] = lastAddress ? [{ kind: "past", text: lastAddress }] : [];
  if (input.typed.trim().length < MIN_ADDRESS_CHARS) return past;
  const suggestions = input.suggestions
    .filter((s) => !lastAddress || !same(suggestionText(s), lastAddress))
    .slice(0, MAX_SUGGESTION_ROWS)
    .map((s): AddressRow => ({ kind: "suggestion", ...s }));
  return [...past, ...suggestions];
}
