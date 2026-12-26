// Phone OutlineChart (design/v4/empty-states/phone-insights.png), the web's twin: the shape of a chart that
// has nothing to show yet, in a ChartCard. Still, and silent to screen readers, as `OutlineRows`.

import { useWindowDimensions, View } from "react-native";
import Svg, { Path } from "react-native-svg";
import { useColors } from "../look";

export type OutlineChartProps = {
  /** bars: a list with a bar under each name. line: for the tinted card's bottom. */
  look: "bars" | "line";
};

const BARS = [
  { opacity: 0.9, name: "22%", bar: "92%" },
  { opacity: 0.6, name: "17%", bar: "66%" },
  { opacity: 0.35, name: "27%", bar: "40%" },
] as const;

const HEIGHT = 84;
const BASE = 72;
const RISE = 58;

export function OutlineChart({ look }: OutlineChartProps) {
  const colors = useColors();
  const { width } = useWindowDimensions();
  if (look === "line") {
    return (
      <View aria-hidden style={{ height: HEIGHT }}>
        <Svg width={width} height={HEIGHT} fill="none">
          <Path
            d={`M8 ${BASE}C${width * 0.4} ${BASE - 8} ${width * 0.6} ${BASE - RISE * 0.7} ${width} ${BASE - RISE}`}
            stroke={colors.chart.busy4}
            strokeWidth={2}
            strokeDasharray={[4, 5]}
          />
        </Svg>
      </View>
    );
  }
  return (
    <View aria-hidden className="gap-5">
      {BARS.map(({ opacity, name, bar }) => (
        <View key={bar} className="gap-2" style={{ opacity }}>
          <View className="h-[9px] rounded-full bg-border-default" style={{ width: name }} />
          <View className="h-[9px] rounded-full bg-bg-selected" style={{ width: bar }} />
        </View>
      ))}
    </View>
  );
}
