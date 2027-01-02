// Who wants the phone's own clock and battery in white now: a blue or black page, in Light too.
import { useSyncExternalStore } from "react";

let asking = 0;
const listeners = new Set<() => void>();
const tell = (by: 1 | -1) => {
  asking += by;
  for (const listener of listeners) listener();
};

/** Until the answer is called. */
export function askLightClock(): () => void {
  tell(1);
  return () => tell(-1);
}

const subscribe = (listener: () => void) => {
  listeners.add(listener);
  return () => {
    listeners.delete(listener);
  };
};
const isLightNow = () => asking > 0;

/** For the root stack: an iPhone takes the clock's color from the screen's options, not from `StatusBar`. */
export const useIsLightClock = (): boolean =>
  useSyncExternalStore(subscribe, isLightNow, isLightNow);
