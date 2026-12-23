import { isMotionReduced } from "./reduced-motion";
import { springTo, useSpringValue } from "./spring";

const PRESSED = 0.97;

/**
 * 97% while pressed; stays at 100% under reduced motion. `style` goes on an `Animated.View`, the two
 * handlers on the `Pressable`.
 */
export function usePressScale() {
  const scale = useSpringValue(1);
  return {
    style: { transform: [{ scale }] },
    onPressIn: () => springTo(scale, isMotionReduced() ? 1 : PRESSED),
    onPressOut: () => springTo(scale, 1),
  };
}
