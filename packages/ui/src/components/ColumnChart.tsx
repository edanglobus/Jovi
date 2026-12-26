// Phone ColumnChart (design/v4/insights/phone-my-month.png, phone-my-week.png): upright bars, a short
// label under each, inside a ChartCard. With large text it is a list: each column's words over its bars.
// Stacked (phone-insights.png): the bars are parts of one column, the first at the bottom.
import { tokens } from "@jovi/tokens";
import { Text, useWindowDimensions, View } from "react-native";
import Svg, { Path } from "react-native-svg";
import { useRoomy } from "../use-roomy";

export type ColumnChartTone = "solid" | "light" | "gray" | "striped";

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
  /** Side by side, or on each other with `isStacked`; sizes 0 to 1. */
  bars: readonly {
    id: string;
    tone: ColumnChartTone;
    size: number;
    /** What a stacked part counts, drawn inside it; one too low for it has none. `title` says it aloud. */
    number?: string;
  }[];
};

export type ColumnChartProps = {
  columns: readonly ColumnChartColumn[];
  /** What each color is, under the bars. */
  legend?: readonly { label: string; tone: ColumnChartTone }[];
  /** The bars of a column are parts of one amount: their sizes together are 1 at most. */
  isStacked?: boolean;
};

/** The tallest bar. */
const TALLEST = 104;
/** The tallest column of parts. */
const TALLEST_STACK = 160;
/** A column of nothing still shows, as a line. */
const SHORTEST = 4;

export const CHART_TONES: Record<ColumnChartTone, string> = {
  solid: "bg-chart-kept",
  light: "bg-chart-light",
  gray: "bg-chart-parts",
  striped: "overflow-hidden bg-chart-card-tint",
};

/** The line of a number inside a part, at normal text. */
const NUMBER_LINE = 18;

const STRIPE_STEP = 5;
/** Enough stripes for any bar here; the bar cuts off the rest. */
const STRIPES_WIDE = 80;

/** Slanted lines from edge to edge. A bar lying down is long and low. */
const stripes = (width: number, height: number) =>
  Array.from(
    { length: Math.ceil((width + height) / STRIPE_STEP) },
    (_, index) => `M${index * STRIPE_STEP} 0l${-height} ${height}`,
  ).join("");
const STANDING = stripes(STRIPES_WIDE, TALLEST_STACK);
const LYING = stripes(600, 12);

/** What a striped part has inside, so it isn't told apart by color alone. */
function Stripes({ tone, lying = false }: { tone: ColumnChartTone; lying?: boolean }) {
  if (tone !== "striped") return null;
  return (
    <Svg width="100%" height="100%">
      <Path
        d={lying ? LYING : STANDING}
        stroke={tokens.color.semantic.chart.stripe}
        strokeWidth={1.75}
      />
    </Svg>
  );
}

export function ColumnChart({ columns, legend = [], isStacked = false }: ColumnChartProps) {
  const roomy = useRoomy();
  return (
    <View className="gap-3">
      {roomy ? (
        <View className="flex-row">
          {columns.map((column) => (
            <Column key={column.id} column={column} isStacked={isStacked} />
          ))}
        </View>
      ) : (
        columns.map((column) => <Lying key={column.id} column={column} />)
      )}
      {legend.length > 0 ? (
        <View className="flex-row flex-wrap gap-x-4 gap-y-1">
          {legend.map(({ label, tone }) => (
            <View key={label} className="flex-row items-center gap-2">
              <View className={`size-3 rounded-[3px] ${CHART_TONES[tone]}`}>
                <Stripes tone={tone} lying />
              </View>
              <Text className="shrink font-sans text-body-small text-text-tertiary">{label}</Text>
            </View>
          ))}
        </View>
      ) : null}
    </View>
  );
}

function Stack({ bars }: Pick<ColumnChartColumn, "bars">) {
  const { fontScale } = useWindowDimensions();
  const parts = bars.filter(({ size }) => size > 0);
  return (
    <View className="flex-col-reverse items-stretch gap-0.5 self-center" style={{ width: "62%" }}>
      {parts.map(({ id, tone, size, number }) => (
        <View
          key={id}
          style={{ height: Math.max(SHORTEST, size * TALLEST_STACK) }}
          className={`rounded-[5px] ${CHART_TONES[tone]}`}
        >
          <Stripes tone={tone} />
          {number !== undefined && size * TALLEST_STACK >= NUMBER_LINE * fontScale ? (
            <View aria-hidden className="absolute inset-0 items-center justify-center">
              <Text className="font-sans text-caption font-[600] tabular-nums text-text-primary">
                {number}
              </Text>
            </View>
          ) : null}
        </View>
      ))}
      {parts.length === 0 ? (
        <View style={{ height: SHORTEST }} className={`rounded-[5px] ${CHART_TONES.gray}`} />
      ) : null}
    </View>
  );
}

function Column({
  column: { label, title, top, value, bars },
  isStacked,
}: {
  column: ColumnChartColumn;
  isStacked: boolean;
}) {
  return (
    <View accessible aria-label={title} className="flex-1 justify-end gap-1">
      {/* Wider than its column when it must be: the next ones have room over them. */}
      {value ? (
        <Text className="-mx-3 text-center font-sans text-caption font-[600] tabular-nums text-text-primary">
          {value}
        </Text>
      ) : null}
      {isStacked ? (
        <Stack bars={bars} />
      ) : (
        <View className="flex-row items-end justify-center gap-0.5 px-1">
          {bars.map(({ id, tone, size }) => (
            <View
              key={id}
              style={{
                height: size > 0 || bars.length === 1 ? Math.max(SHORTEST, size * TALLEST) : 0,
              }}
              className={`max-w-8 flex-1 rounded-[5px] ${CHART_TONES[tone]}`}
            >
              <Stripes tone={tone} />
            </View>
          ))}
        </View>
      )}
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
        >
          <Stripes tone={tone} lying />
        </View>
      ))}
    </View>
  );
}
