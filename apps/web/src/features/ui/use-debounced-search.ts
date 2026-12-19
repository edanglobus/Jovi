import { useEffect, useState } from "react";
import { SEARCH_DEBOUNCE_MS, searchText } from "./search";

/**
 * The search text as asked, 250 ms after the last key (`searchText` rules); `onSettle` runs when
 * it changes (pages go back to page one). `setAsked` skips the wait.
 */
export function useDebouncedSearch(text: string, onSettle: () => void) {
  const [asked, setAsked] = useState<string | undefined>(undefined);
  useEffect(() => {
    const wanted = searchText(text);
    const timer = setTimeout(() => {
      if (wanted === asked) return;
      setAsked(wanted);
      onSettle();
    }, SEARCH_DEBOUNCE_MS);
    return () => clearTimeout(timer);
  }, [text, asked, onSettle]);
  return { asked, setAsked };
}
