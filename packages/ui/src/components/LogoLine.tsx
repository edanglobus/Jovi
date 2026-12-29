// Phone LogoLine (design/v4/servlex-look): the Servlex mark as progress. The line fills with what is
// done, and its dot is white once all is. Silent: the words beside it say the same.
import { useEffect, useRef } from "react";
import { Animated } from "react-native";
import Svg, { Circle, Path } from "react-native-svg";
import { LOGO_LINE, shareDone } from "../icons/logo-line";
import { useColors } from "../look";
import { isMotionReduced, watchReducedMotion } from "../motion/reduced-motion";

const MovingPath = Animated.createAnimatedComponent(Path);
const { path, length, width, dot, viewBox } = LOGO_LINE;
/** One more job done: long enough to see, short enough not to wait for. */
const DRAW_MS = 500;

const LINE = { d: path, fill: "none", strokeWidth: width, strokeLinecap: "round" } as const;

export type LogoLineProps = { done: number; all: number; size: number };

export function LogoLine({ done, all, size }: LogoLineProps) {
  const { day } = useColors();
  const share = shareDone(done, all);
  const drawn = useRef(new Animated.Value(share)).current;
  useEffect(watchReducedMotion, []);
  useEffect(() => {
    if (isMotionReduced()) drawn.setValue(share);
    // An SVG line is not the native driver's to move.
    else
      Animated.timing(drawn, { toValue: share, duration: DRAW_MS, useNativeDriver: false }).start();
  }, [drawn, share]);
  return (
    <Svg
      aria-hidden
      accessibilityElementsHidden
      importantForAccessibility="no-hide-descendants"
      width={size}
      height={size}
      viewBox={viewBox}
    >
      <Path {...LINE} stroke={day.track} />
      {/* A line of no length would still show its round end. */}
      {share > 0 ? (
        <MovingPath
          {...LINE}
          stroke={day.text}
          strokeDasharray={[length, length * 2]}
          strokeDashoffset={drawn.interpolate({ inputRange: [0, 1], outputRange: [length, 0] })}
        />
      ) : null}
      <Circle {...dot} fill={share === 1 ? day.text : day.track} />
    </Svg>
  );
}
