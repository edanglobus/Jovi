// Phone FramePlayer: a short movement from one picture that holds all its frames, so it needs no video
// or animation package. Plays once and stays on its last frame. With reduced motion only `still` shows.
import { useEffect, useMemo, useRef, useState } from "react";
import { Animated, Easing, Image, type ImageSourcePropType, View } from "react-native";
import { frameSteps } from "../motion/frames";
import { isMotionReduced, watchReducedMotion } from "../motion/reduced-motion";

export type FramePlayerProps = {
  /** In place of the frames with reduced motion, or when they can't load. */
  still: ImageSourcePropType;
  /** Square frames, row by row. */
  sheet: ImageSourcePropType;
  columns: number;
  rows: number;
  /** Which frame shows when; one can come more than once. */
  order: readonly number[];
  framesPerSecond: number;
  size: number;
};

// The sheet moves to the left in every language, and no press lands on it.
const BOX = { pointerEvents: "none", direction: "ltr" } as const;

export function FramePlayer({
  still,
  sheet,
  columns,
  rows,
  order,
  framesPerSecond,
  size,
}: FramePlayerProps) {
  const [moves, setMoves] = useState(() => !isMotionReduced());
  useEffect(watchReducedMotion, []);
  const [loaded, setLoaded] = useState(false);
  const time = useRef(new Animated.Value(0)).current;
  const place = useMemo(() => {
    const { inputRange, x, y } = frameSteps(order, columns);
    const at = (frames: number[]) =>
      time.interpolate({
        inputRange,
        outputRange: frames.map((frame) => frame * size),
        extrapolate: "clamp",
      });
    return [{ translateX: at(x) }, { translateY: at(y) }];
  }, [order, columns, size, time]);

  useEffect(() => {
    if (!loaded) return undefined;
    const play = Animated.timing(time, {
      toValue: order.length - 1,
      duration: ((order.length - 1) / framesPerSecond) * 1000,
      easing: Easing.linear,
      useNativeDriver: true,
    });
    play.start();
    return () => play.stop();
  }, [loaded, order, framesPerSecond, time]);

  const box = { width: size, height: size };
  return (
    // Decoration: silent, and no press lands on it.
    <View aria-hidden className="overflow-hidden" style={[box, BOX]}>
      {moves ? (
        <Animated.Image
          source={sheet}
          onLoad={() => setLoaded(true)}
          onError={() => setMoves(false)}
          accessibilityIgnoresInvertColors
          className="absolute start-0 top-0"
          style={{
            width: size * columns,
            height: size * rows,
            opacity: loaded ? 1 : 0,
            transform: place,
          }}
        />
      ) : (
        <Image source={still} style={box} accessibilityIgnoresInvertColors />
      )}
    </View>
  );
}
