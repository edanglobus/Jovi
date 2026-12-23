// The search box rules every owner table shares (product spec F10). Moved down from jobs (B105).
import { oneLine } from "@jovi/shared";

/** Quiet time after the last key before the search is asked (product spec F10). */
export const SEARCH_DEBOUNCE_MS = 250;
/** The search routes' shortest `q` (contract `min(2)`); shorter text asks without `q`. */
export const SEARCH_MIN_LENGTH = 2;

/** The search text as sent: one clean line, or nothing when shorter than the routes take. */
export function searchText(text: string): string | undefined {
  const line = oneLine(text);
  return line.length >= SEARCH_MIN_LENGTH ? line : undefined;
}
