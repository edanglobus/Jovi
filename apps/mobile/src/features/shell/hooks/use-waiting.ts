// How many moves and closes wait on this phone (F15). The tech-job feature owns the queue and
// sets the count here, so the bar on every tab can show it without the shell knowing the queue.
import { useSyncExternalStore } from "react";

let waiting = 0;
const listeners = new Set<() => void>();

export function setWaitingCount(count: number) {
  if (count === waiting) return;
  waiting = count;
  for (const listener of listeners) listener();
}

const subscribe = (listener: () => void) => {
  listeners.add(listener);
  return () => {
    listeners.delete(listener);
  };
};

export const useWaitingCount = (): number => useSyncExternalStore(subscribe, () => waiting);
