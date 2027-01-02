// A color at the top that runs into the one under it (B676), or into nothing. Behind everything, silent, no touches.
import { useId } from "react";
import { type DimensionValue, View } from "react-native";
import Svg, { Defs, LinearGradient, Rect, Stop } from "react-native-svg";
import { useBoxKey } from "../use-box-key";

export function TopFade({
  from,
  to,
  height,
}: {
  from: string;
  /** Left out: the color runs out. */
  to?: string;
  height: DimensionValue;
}) {
  // A browser looks for an id in the whole page.
  const id = useId();
  const { key, onLayout } = useBoxKey();
  if (from === to) return null;
  return (
    <View
      aria-hidden
      onLayout={onLayout}
      style={{ position: "absolute", top: 0, start: 0, end: 0, height, pointerEvents: "none" }}
    >
      <Svg key={key} width="100%" height="100%">
        <Defs>
          <LinearGradient id={id} x1="0" y1="0" x2="0" y2="1">
            <Stop offset="0" stopColor={from} />
            <Stop offset="1" stopColor={to ?? from} stopOpacity={to ? 1 : 0} />
          </LinearGradient>
        </Defs>
        <Rect width="100%" height="100%" fill={`url(#${id})`} />
      </Svg>
    </View>
  );
}
