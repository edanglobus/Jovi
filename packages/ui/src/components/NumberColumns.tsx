// Phone NumberColumns (design/v4/insights/phone-my-month-employers.png): one big number per name, side by
// side with a line between, in the tinted ChartCard; under each other when
// there are more than two, or no room. Never add them up here: each is its own business.
import { Text, View } from "react-native";
import { useWide } from "../use-wide";
import { CHART_TONES, type ColumnChartTone } from "./ColumnChart";

export type NumberColumn = {
  id: string;
  name: string;
  /** Its color in the chart under it; null: no such chart. */
  tone?: ColumnChartTone | null;
  amount: string;
  /** Short lines under the number, as "32 jobs". */
  lines: readonly string[];
};

export type NumberColumnsProps = {
  columns: readonly NumberColumn[];
};

export function NumberColumns({ columns }: NumberColumnsProps) {
  const wide = useWide();
  const stacked = !wide || columns.length > 2;
  return (
    <View className={`px-5 pb-5 ${stacked ? "flex-col" : "flex-row"}`}>
      {columns.map((column, index) => (
        <View key={column.id} className={`${stacked ? "" : "flex-1"} ${sideOf(index, stacked)}`}>
          <Numbers column={column} />
        </View>
      ))}
    </View>
  );
}

function sideOf(index: number, stacked: boolean): string {
  if (index === 0) return stacked ? "pb-4" : "pe-4";
  return stacked ? "border-t border-chart-busy-3 py-4" : "border-s border-chart-busy-3 ps-5";
}

function Numbers({ column: { name, tone, amount, lines } }: { column: NumberColumn }) {
  return (
    <View accessible>
      <View className="flex-row items-center gap-2">
        {tone ? <View className={`size-3 rounded-[3px] ${CHART_TONES[tone]}`} /> : null}
        <Text className="shrink font-sans text-body text-text-secondary">{name}</Text>
      </View>
      <Text
        adjustsFontSizeToFit
        numberOfLines={1}
        className="font-sans text-display font-[600] tabular-nums text-text-primary"
      >
        {amount}
      </Text>
      {lines.map((line) => (
        <Text key={line} className="font-sans text-body text-text-secondary">
          {line}
        </Text>
      ))}
    </View>
  );
}
