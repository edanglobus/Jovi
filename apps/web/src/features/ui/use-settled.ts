import { useEffect, useState } from "react";
import { SEARCH_DEBOUNCE_MS } from "./search";

/** The value once the owner stops changing it for the search's debounce (250 ms). */
export function useSettled<T>(value: T): T {
  const [settled, setSettled] = useState(value);
  useEffect(() => {
    const timer = setTimeout(() => setSettled(value), SEARCH_DEBOUNCE_MS);
    return () => clearTimeout(timer);
  }, [value]);
  return settled;
}
