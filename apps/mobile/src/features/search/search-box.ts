// The Jobs tab search box: waits for typing to stop (product spec F10: 250 ms), then asks with
// `q`, or without it under MIN_QUERY_CHARS (the API refuses a shorter `q`). Plain TS so it is
// tested without React; screens/JobsList.tsx wraps it.
import { oneLine } from "@jovi/shared";

export const SEARCH_TYPING_WAIT_MS = 250;
/** jobFiltersSchema `q` takes 2 to 100 characters. */
export const MIN_QUERY_CHARS = 2;

export function createSearchBox(deps: { onQuery(q: string | undefined): void }) {
  let timer: ReturnType<typeof setTimeout> | undefined;
  return {
    type(text: string) {
      clearTimeout(timer);
      const line = oneLine(text);
      timer = setTimeout(
        () => deps.onQuery(line.length >= MIN_QUERY_CHARS ? line : undefined),
        SEARCH_TYPING_WAIT_MS,
      );
    },
    /** Clear filters, or the screen going away: no late ask. */
    stop() {
      clearTimeout(timer);
    },
  };
}
