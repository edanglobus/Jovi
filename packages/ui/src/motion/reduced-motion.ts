import { AccessibilityInfo } from "react-native";

// One listener for the whole app. Until the phone has answered, motion counts as reduced.
let reduced = true;
let heard = false;
let watching = false;
let known: Promise<void> = Promise.resolve();

function hear(next: boolean) {
  reduced = next;
  heard = true;
}

/** Starts to follow the phone's reduced motion setting; more calls do nothing. */
export function watchReducedMotion(): void {
  if (watching) return;
  watching = true;
  AccessibilityInfo.addEventListener("reduceMotionChanged", hear);
  known = AccessibilityInfo.isReduceMotionEnabled()
    .then((now) => {
      // A change that came first is newer than this answer.
      if (!heard) hear(now);
    })
    .catch(() => {
      // No answer: nothing moves.
    });
}

/** When the phone has answered: for what moves as the app opens, before anyone could ask. */
export const motionKnown = (): Promise<void> => known;

export const isMotionReduced = (): boolean => reduced;
