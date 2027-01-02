// Phone LiveDot (B999): a green dot with a soft ring that grows and fades, on a job that is under way right now.
// The row says it in words.
import { Animated, View } from "react-native";
import { usePulse } from "../motion/use-pulse";

export function LiveDot() {
  const pulse = usePulse();
  const scale = pulse.interpolate({ inputRange: [0, 1], outputRange: [1, 2.5] });
  const opacity = pulse.interpolate({ inputRange: [0, 1], outputRange: [0.45, 0] });
  return (
    <View aria-hidden className="mx-1 size-2 shrink-0">
      <Animated.View className="absolute inset-0" style={{ opacity, transform: [{ scale }] }}>
        <View className="size-2 rounded-full bg-fg-live" />
      </Animated.View>
      <View className="size-2 rounded-full bg-fg-live" />
    </View>
  );
}
