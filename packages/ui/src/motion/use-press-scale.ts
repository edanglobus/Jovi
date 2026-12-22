import { useEffect, useState } from "react";
import { Animated, Easing } from "react-native";
import { isMotionReduced, watchReducedMotion } from "./reduced-motion";

const PRESSED = 0.97;

/** The web's PRESS_SPRING (`web/layer.ts`): 350 ms and a little past its end. */
const PRESS_SPRING = { duration: 350, easing: Easing.bezier(0.22, 1.3, 0.36, 1) };

/**
 * 97% while pressed; stays at 100% under reduced motion. `style` goes on an `Animated.View`, the two
 * handlers on the `Pressable`. React Native's own Animated: Reanimated is too big for one press.
 */
export function usePressScale() {
  const [scale] = useState(() => new Animated.Value(1));
  useEffect(watchReducedMotion, []);

  const moveTo = (toValue: number) => {
    if (isMotionReduced()) scale.setValue(1);
    else Animated.timing(scale, { ...PRESS_SPRING, toValue, useNativeDriver: true }).start();
  };
  return {
    style: { transform: [{ scale }] },
    onPressIn: () => moveTo(PRESSED),
    onPressOut: () => moveTo(1),
  };
}
