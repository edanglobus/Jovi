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
  /** Beside the label, quiet, as "12"; `words` are read aloud, as "12 jobs". */
  count?: { text: string; words: string };
  /** At the end of the line, as "$276 per job"; the best one is blue, and must say so too. */
  lineEnd?: { text: string; isBest?: boolean };
  /** What to compare with, 0 to 1: a tick on the bar, which then shows its whole length. */
  mark?: number;
};

export type BarListProps = {
  rows: readonly BarListRow[];
  /** The ids of the rows with a full blue bar; null or left out: none. */
  top?: string | readonly string[] | null;
};

export function BarList({ rows, top = null }: BarListProps) {
  const isTop = (id: string) =>
    typeof top === "string" ? id === top : (top?.includes(id) ?? false);
  return (
    <View>
      {rows.map((row) => (
        <Row key={row.id} row={row} isTop={isTop(row.id)} />
      ))}
    </View>
  );
}

function Row({ row, isTop }: { row: BarListRow; isTop: boolean }) {
  const { label, value, line, size, isGray = false, count, lineEnd, mark } = row;
  const tone = isTop ? "bg-chart-kept" : isGray ? "bg-chart-parts" : "bg-chart-light";
  return (
    <View
      accessible
      aria-label={[label, count?.words, value, line, lineEnd?.text].filter(Boolean).join(", ")}
      className="gap-1.5 border-t border-border-default py-3"
    >
      <View className="flex-row flex-wrap justify-between gap-x-4">
        <Text className="shrink font-sans text-body font-[500] text-text-primary">
          {label}
          {count ? (
            <Text className="font-[400] text-text-tertiary">{`  ${count.text}`}</Text>
          ) : null}
        </Text>
        <Text className="font-sans text-body font-[500] tabular-nums text-text-primary">
          {value}
        </Text>
      </View>
      {size === undefined ? null : <Bar size={size} mark={mark} tone={tone} />}
      {lineEnd ? (
        <View className="flex-row flex-wrap justify-between gap-x-4">
          <Text className={LINE}>{line}</Text>
          <Text
            className={`font-sans text-body-small tabular-nums ${lineEnd.isBest ? "font-[600] text-text-link" : "font-[400] text-text-tertiary"}`}
          >
            {lineEnd.text}
          </Text>
        </View>
      ) : line ? (
        <Text className={LINE}>{line}</Text>
      ) : null}
    </View>
  );
}

const LINE = "font-sans text-body-small text-text-tertiary";
const percent = (size: number) => `${Math.round(size * 100)}%` as const;

function Bar({ size, mark, tone }: { size: number; mark: number | undefined; tone: string }) {
  const bar = <View style={{ width: percent(size) }} className={`h-1.5 rounded-[2px] ${tone}`} />;
  if (mark === undefined) return bar;
  return (
    <View className="my-1 rounded-[2px] bg-bg-selected">
      {bar}
      <View
        style={{ start: percent(mark) }}
        className="absolute -inset-y-1 w-[3px] rounded-full bg-text-primary"
      />
    </View>
  );
}
