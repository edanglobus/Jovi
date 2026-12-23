// Phone BarList (design/v4/insights/phone-my-month.png): rows with a value and a bar, inside a ChartCard.
// The web's twin.
import { Text, View } from "react-native";

export type BarListRow = {
  id: string;
  label: string;
  /** The bar in words, as "$77 a job". */
  value: string;
  /** Under it, as "4 jobs, $307 in all". */
  line?: string;
  /** The bar's length, 0 to 1; left out, the row has no bar. */
  size?: number;
  /** A gray bar: too few to compare. The line must say so. */
  isGray?: boolean;
};

export type BarListProps = {
  rows: readonly BarListRow[];
  /** The id of the row with the full blue bar; null or left out: none. */
  top?: string | null;
};

export function BarList({ rows, top = null }: BarListProps) {
  return (
    <View>
      {rows.map(({ id, label, value, line, size, isGray = false }) => (
        <View
          key={id}
          accessible
          aria-label={[label, value, line].filter(Boolean).join(", ")}
          className="gap-1.5 border-t border-border-default py-3"
        >
          <View className="flex-row flex-wrap justify-between gap-x-4">
            <Text className="shrink font-sans text-body font-[500] text-text-primary">{label}</Text>
            <Text className="font-sans text-body font-[500] tabular-nums text-text-primary">
              {value}
            </Text>
          </View>
          {size === undefined ? null : (
            <View
              style={{ width: `${Math.round(size * 100)}%` }}
              className={`h-1.5 rounded-[2px] ${id === top ? "bg-chart-kept" : isGray ? "bg-chart-parts" : "bg-chart-light"}`}
            />
          )}
          {line ? (
            <Text className="font-sans text-body-small text-text-tertiary">{line}</Text>
          ) : null}
        </View>
      ))}
    </View>
  );
}
