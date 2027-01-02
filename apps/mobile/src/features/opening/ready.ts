// Today says here that there is something to see, so the opening page leaves. Kept outside React: the page
// that waits is over the tabs, and the one that knows is inside them.
import { useEffect, useSyncExternalStore } from "react";

let isReady = false;
const listeners = new Set<() => void>();

export function dayIsReady(): void {
  if (isReady) return;
  isReady = true;
  for (const listener of listeners) listener();
}

/** Called by Today: `ready` once it shows the day, or why it can't. */
export function useDayIsReady(ready: boolean): void {
  useEffect(() => {
    if (ready) dayIsReady();
  }, [ready]);
}

const subscribe = (listener: () => void) => {
  listeners.add(listener);
  return () => void listeners.delete(listener);
};

export const useIsDayReady = (): boolean => useSyncExternalStore(subscribe, () => isReady);
