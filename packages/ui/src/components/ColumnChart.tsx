// Phone ColumnChart (design/v4/insights/phone-my-month.png, phone-my-week.png): upright bars, a short
// label under each, inside a ChartCard. With large text it is a list: each column's words over its bars.
import { Text, View } from "react-native";
import { useRoomy } from "../use-roomy";

export type ColumnChartTone = "solid" | "light" | "gray";

export type ColumnChartColumn = {
  id: string;
  /** Under the bars, as "Nov". */
  label: string;
  /** The column in words, as "November: $3,457": read aloud. */
  title: string;
  /** The one with the strong label. */
  top: boolean;
  /** Over the bars, as "$3,457". */
  value?: string;
  /** Side by side; sizes 0 to 1. */
  bars: readonly { id: string; tone: ColumnChartTone; size: number }[];
};

export type ColumnChartProps = {
  columns: readonly ColumnChartColumn[];
  /** What each color is, under the bars. */
  legend?: readonly { label: string; tone: ColumnChartTone }[];
};

/** The tallest bar. */
const TALLEST = 104;
/** A column of nothing still shows, as a line. */
const SHORTEST = 4;

export const CHART_TONES: Record<ColumnChartTone, string> = {
  solid: "bg-chart-kept",
  light: "bg-chart-light",
  gray: "bg-chart-parts",
};

export function ColumnChart({ columns, legend = [] }: ColumnChartProps) {
  const roomy = useRoomy();
  return (
    <View className="gap-3">
      {roomy ? (
        <View className="flex-row">
          {columns.map((column) => (
            <Column key={column.id} column={column} />
          ))}
        </View>
      ) : (
        columns.map((column) => <Lying key={column.id} column={column} />)
      )}
      {legend.length > 0 ? (
        <View className="flex-row flex-wrap gap-x-4 gap-y-1">
          {legend.map(({ label, tone }) => (
            <View key={label} className="flex-row items-center gap-2">
              <View className={`size-3 rounded-[3px] ${CHART_TONES[tone]}`} />
              <Text className="shrink font-sans text-body-small text-text-tertiary">{label}</Text>
            </View>
          ))}
        </View>
      ) : null}
    </View>
  );
}

function Column({ column: { label, title, top, value, bars } }: { column: ColumnChartColumn }) {
  return (
    <View accessible aria-label={title} className="flex-1 justify-end gap-1">
      {/* Wider than its column when it must be: the next ones have room over them. */}
      {value ? (
        <Text className="-mx-3 text-center font-sans text-caption font-[600] tabular-nums text-text-primary">
          {value}
        </Text>
      ) : null}
      <View className="flex-row items-end justify-center gap-0.5 px-1">
        {bars.map(({ id, tone, size }) => (
          <View
            key={id}
            style={{
              height: size > 0 || bars.length === 1 ? Math.max(SHORTEST, size * TALLEST) : 0,
            }}
            className={`max-w-8 flex-1 rounded-[5px] ${CHART_TONES[tone]}`}
          />
        ))}
      </View>
      <Text
        className={`mt-1 text-center font-sans text-caption ${top ? "font-[600] text-text-primary" : "font-[400] text-text-tertiary"}`}
      >
        {label}
      </Text>
    </View>
  );
}

function Lying({ column: { title, top, bars } }: { column: ColumnChartColumn }) {
  return (
    <View accessible className="gap-1">
      <Text
        className={`font-sans text-body-small text-text-primary ${top ? "font-[600]" : "font-[400]"}`}
      >
        {title}
      </Text>
      {bars.map(({ id, tone, size }) => (
        <View
          key={id}
          style={{ width: `${Math.round(size * 100)}%` }}
          className={`h-1.5 rounded-[2px] ${CHART_TONES[tone]}`}
        />
      ))}
    </View>
  );
}
