// Phone HeatGrid (design/v4/insights/phone-insights.png): the days across, hours down, darker for more. The
// web's name; there the hours go across. A screen reader hears one row in one stop.
import { Text, useWindowDimensions, View } from "react-native";

export type HeatGridProps = {
  /** The days, short ("M"): seven stand side by side at 320 wide. */
  columns: readonly string[];
  /** The hours; `size` is 0 to 1 against the busiest block, `title` its words. */
  rows: readonly { label: string; cells: readonly { size: number; title: string }[] }[];
};

/** None, then five shades. */
const SHADES = [
  "bg-chart-none",
  "bg-chart-card-tint",
  "bg-chart-busy-2",
  "bg-chart-busy-3",
  "bg-chart-busy-4",
  "bg-chart-kept",
] as const;
const MOST = SHADES.length - 1;
const shadeOf = (size: number) => SHADES[Math.min(MOST, Math.max(0, Math.ceil(size * MOST)))];

/** Every second row has its hour. */
const LABEL_STEP = 2;
/** "10 AM" at normal text. */
const LABEL_WIDTH = 48;

const WORDS = "font-sans text-caption font-[400] text-text-secondary";

export function HeatGrid({ columns, rows }: HeatGridProps) {
  const label = { width: LABEL_WIDTH * useWindowDimensions().fontScale };
  return (
    <View className="gap-1">
      <View aria-hidden className="flex-row gap-1">
        <View style={label} />
        {columns.map((column, index) => (
          // biome-ignore lint/suspicious/noArrayIndexKey: two days share a letter, and they keep their places
          <Text key={index} className={`flex-1 text-center ${WORDS}`}>
            {column}
          </Text>
        ))}
      </View>
      {rows.map((row, index) => (
        <View
          key={row.label}
          accessible
          aria-label={row.cells.map(({ title }) => title).join(", ")}
          className="flex-row items-center gap-1"
        >
          <View style={label}>
            {index % LABEL_STEP === 0 ? <Text className={WORDS}>{row.label}</Text> : null}
          </View>
          {row.cells.map(({ title, size }) => (
            <View key={title} className={`h-[22px] flex-1 rounded-[5px] ${shadeOf(size)}`} />
          ))}
        </View>
      ))}
    </View>
  );
}

export type HeatLegendProps = { from: string; to: string };

/** The shades from quiet to busy, under the grid. */
export function HeatLegend({ from, to }: HeatLegendProps) {
  const words = "font-sans text-body-small text-text-tertiary";
  return (
    <View className="flex-row flex-wrap items-center gap-1">
      <Text className={`me-1 ${words}`}>{from}</Text>
      {SHADES.map((shade) => (
        <View key={shade} className={`size-3.5 rounded-[4px] ${shade}`} />
      ))}
      <Text className={`ms-1 ${words}`}>{to}</Text>
    </View>
  );
}
