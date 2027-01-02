// The blue of the Servlex look, behind Today's card and the page of a closed job.
import { useId } from "react";
import { View } from "react-native";
import Svg, { Defs, LinearGradient, Rect, Stop } from "react-native-svg";
import { useColors } from "../look";
import { useBoxKey } from "../use-box-key";

export function DayBlue() {
  const { day } = useColors();
  const id = useId();
  const { key, onLayout } = useBoxKey();
  return (
    <View
      aria-hidden
      onLayout={onLayout}
      className="absolute inset-0"
      style={{ pointerEvents: "none" }}
    >
      <Svg key={key} width="100%" height="100%">
        <Defs>
          <LinearGradient id={id} x1="0" y1="0" x2="1" y2="1">
            <Stop offset="0" stopColor={day.from} />
            <Stop offset="0.45" stopColor={day.middle} />
            <Stop offset="1" stopColor={day.to} />
          </LinearGradient>
        </Defs>
        <Rect width="100%" height="100%" fill={`url(#${id})`} />
      </Svg>
    </View>
  );
}
