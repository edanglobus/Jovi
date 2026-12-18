// How many moves and closes wait on this phone (F15). The tech-job feature owns the queue and
// sets the count here, so the bar on every tab can show it without the shell knowing the queue.
import { useSyncExternalStore } from "react";
import type { UnsentSource } from "../sign-out-warning";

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

// What waits, by kind, and how to drop it, for the sign-out warning (B243). Set by the same
// feature, null while no one is signed in.
let unsentSource: UnsentSource | null = null;

export function setUnsentSource(source: UnsentSource | null) {
  unsentSource = source;
}

export const currentUnsentSource = (): UnsentSource | null => unsentSource;
