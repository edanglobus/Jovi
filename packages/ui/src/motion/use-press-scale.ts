import {
  ReduceMotion,
  useAnimatedStyle,
  useSharedValue,
  type WithSpringConfig,
  withSpring,
} from "react-native-reanimated";

/** The phone twin of the web's PRESS_SPRING: 350 ms and a little past its end. */
const PRESS_SPRING: WithSpringConfig = {
  duration: 350,
  dampingRatio: 0.75,
  reduceMotion: ReduceMotion.System,
};

/** 97% while pressed. `style` goes on an `Animated.View`, the two handlers on the `Pressable`. */
export function usePressScale() {
  const scale = useSharedValue(1);
  const style = useAnimatedStyle(() => ({ transform: [{ scale: scale.value }] }));
  return {
    style,
    onPressIn: () => scale.set(withSpring(0.97, PRESS_SPRING)),
    onPressOut: () => scale.set(withSpring(1, PRESS_SPRING)),
  };
}
