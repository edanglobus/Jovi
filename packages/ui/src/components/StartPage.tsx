// Phone StartPage (design/v4/bax/phone-start.png): while the app opens. The picture sits in the middle,
// as on the phone's own start screen before it, so nothing jumps; the words come under it.
import { type ReactNode, useEffect, useState } from "react";
import { Animated, StyleSheet, Text, View } from "react-native";
import { isMotionReduced, watchReducedMotion } from "../motion/reduced-motion";

const FADE_MS = 200;

export type StartPageProps = {
  /** Decoration: silent. */
  picture: ReactNode;
  logo: ReactNode;
  /** One short line: what the wait is for. */
  line: string;
  /** The app under it can be seen: it fades out, and lets every press through at once. */
  isLeaving?: boolean;
};

/** Fills its parent, over what stands there. */
export function StartPage({ picture, logo, line, isLeaving = false }: StartPageProps) {
  const [opacity] = useState(() => new Animated.Value(1));
  useEffect(watchReducedMotion, []);
  useEffect(() => {
    if (!isLeaving) return;
    if (isMotionReduced()) return opacity.setValue(0);
    Animated.timing(opacity, { toValue: 0, duration: FADE_MS, useNativeDriver: true }).start();
  }, [isLeaving, opacity]);
  return (
    <Animated.View
      style={[StyleSheet.absoluteFill, { opacity }]}
      pointerEvents={isLeaving ? "none" : "auto"}
      accessibilityViewIsModal={!isLeaving}
      aria-hidden={isLeaving}
    >
      <View className="flex-1 items-center justify-center overflow-hidden bg-bg-page">
        <View>
          <View aria-hidden>{picture}</View>
          <View className="absolute -inset-x-16 top-full items-center gap-2.5">
            {logo}
            <Text className="text-center font-sans text-body text-text-tertiary">{line}</Text>
          </View>
        </View>
      </View>
    </Animated.View>
  );
}
