// The pale blue behind a 3D picture of the Servlex look, paler to the bottom. It fills its box.
import { useId } from "react";
import { View } from "react-native";
import Svg, { Defs, LinearGradient, Rect, Stop } from "react-native-svg";
import { useColors } from "../look";
import { useBoxKey } from "../use-box-key";

export function PaleBlue() {
  const { step } = useColors();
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
          <LinearGradient id={id} x1="0" y1="0" x2="0" y2="1">
            <Stop offset="0" stopColor={step.accepted} stopOpacity="0.2" />
            <Stop offset="1" stopColor={step.accepted} stopOpacity="0.07" />
          </LinearGradient>
        </Defs>
        <Rect width="100%" height="100%" fill={`url(#${id})`} />
      </Svg>
    </View>
  );
}
