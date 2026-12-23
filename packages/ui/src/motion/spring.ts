import { useEffect, useState } from "react";
import { Animated, Easing } from "react-native";
import { isMotionReduced, watchReducedMotion } from "./reduced-motion";

/** The web's PRESS_SPRING (`web/layer.ts`): 350 ms and a little past its end. */
const PRESS_SPRING = { duration: 350, easing: Easing.bezier(0.22, 1.3, 0.36, 1) };

/** A number to move with `springTo`. React Native's own Animated: Reanimated is too big for this. */
export function useSpringValue(start: number): Animated.Value {
  const [value] = useState(() => new Animated.Value(start));
  useEffect(watchReducedMotion, []);
  return value;
}

/** Moves on the press spring; jumps under reduced motion. */
export function springTo(value: Animated.Value, toValue: number): void {
  if (isMotionReduced()) value.setValue(toValue);
  else Animated.timing(value, { ...PRESS_SPRING, toValue, useNativeDriver: true }).start();
}
