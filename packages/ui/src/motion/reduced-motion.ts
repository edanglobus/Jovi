import { AccessibilityInfo } from "react-native";

// One listener for the whole app. Until the phone has answered, motion counts as reduced.
let reduced = true;
let heard = false;
let watching = false;

function hear(next: boolean) {
  reduced = next;
  heard = true;
}

/** Starts to follow the phone's reduced motion setting; more calls do nothing. */
export function watchReducedMotion(): void {
  if (watching) return;
  watching = true;
  AccessibilityInfo.addEventListener("reduceMotionChanged", hear);
  AccessibilityInfo.isReduceMotionEnabled()
    .then((now) => {
      // A change that came first is newer than this answer.
      if (!heard) hear(now);
    })
    .catch(() => {
      // No answer: nothing moves.
    });
}

export const isMotionReduced = (): boolean => reduced;
