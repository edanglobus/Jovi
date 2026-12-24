import { useIsFocused } from "expo-router";
import { useEffect, useRef } from "react";
import { useAppActive } from "../../shell";

/** Reads again each time the screen or the app comes back to the front; the first read is the query's. */
export function useFrontRead(read: () => void) {
  const isFocused = useIsFocused();
  const isInFront = useAppActive() && isFocused;
  const wasInFront = useRef(isInFront);
  const latest = useRef(read);
  latest.current = read;
  useEffect(() => {
    if (isInFront && !wasInFront.current) latest.current();
    wasInFront.current = isInFront;
  }, [isInFront]);
}
