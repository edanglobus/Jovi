import { useEffect, useState } from "react";
import { AccessibilityInfo, Animated, Easing } from "react-native";

const PULSE_MS = 1800;

const pulseOf = (value: Animated.Value) =>
  Animated.loop(
    Animated.timing(value, {
      toValue: 1,
      duration: PULSE_MS,
      easing: Easing.out(Easing.quad),
      useNativeDriver: true,
    }),
  );

/** Goes from 0 to 1 again and again; stays at 0 under reduced motion, and until the phone has answered. */
export function usePulse(): Animated.Value {
  const [value] = useState(() => new Animated.Value(0));
  useEffect(() => {
    let pulse: Animated.CompositeAnimation | null = null;
    let isGone = false;
    let hasChanged = false;
    const follow = (isReduced: boolean) => {
      pulse?.stop();
      value.setValue(0);
      // A new loop each time: one that was stopped doesn't start again.
      pulse = isReduced ? null : pulseOf(value);
      pulse?.start();
    };
    const listener = AccessibilityInfo.addEventListener("reduceMotionChanged", (isReduced) => {
      hasChanged = true;
      follow(isReduced);
    });
    AccessibilityInfo.isReduceMotionEnabled()
      .then((isReduced) => {
        if (!isGone && !hasChanged) follow(isReduced);
      })
      .catch(() => {
        // No answer: nothing moves.
      });
    return () => {
      isGone = true;
      listener.remove();
      pulse?.stop();
    };
  }, [value]);
  return value;
}
