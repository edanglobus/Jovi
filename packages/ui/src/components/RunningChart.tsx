// Phone RunningChart (design/v4/insights/phone-my-month.png): running totals by day as lines, along the
// bottom of the tinted ChartCard. The web's twin. Each line is read aloud day by day.
import { useState } from "react";
import { Text, useWindowDimensions, View } from "react-native";
import Svg, { Path } from "react-native-svg";
import { themed, useColors } from "../look";

export type RunningChartLine = {
  id: string;
  /** In the legend, as "December". */
  label: string;
  /** solid: this month, filled below. dotted: what is booked. thin: the month before. */
  look: "solid" | "dotted" | "thin";
  /** `size` 0 to 1; `title` is the amount in words. */
  points: readonly { day: number; size: number; title: string }[];
};

export type RunningChartProps = {
  /** Days in the month. */
  days: number;
  lines: readonly RunningChartLine[];
  /** Words under the lines. A `strong` one wins when two are too close. */
  marks?: readonly { day: number; label: string; strong?: boolean }[];
};

const HEIGHT = 168;
// The last day leaves room for its dot, the lowest value for the words.
const LAST_X = 0.95;
const TOP_Y = 0.08 * HEIGHT;
const BOTTOM_Y = 0.78 * HEIGHT;
/** Two marks closer than this (points, at normal text) would touch. */
const MARK_ROOM = 64;
const DOT = 12;
/** The page's sides, outside the card. */
const PAGE_SIDES = 32;

const useStrokes = themed((colors) => ({
  solid: { stroke: colors.chart.kept, strokeWidth: 2.5 },
  dotted: { stroke: colors.chart.kept, strokeWidth: 2.5, strokeDasharray: [0.1, 5] },
  thin: { stroke: colors.fg.icon, strokeWidth: 1.25 },
}));

const KEYS: Record<RunningChartLine["look"], string> = {
  solid: "border-t-[3px] border-solid border-chart-kept",
  dotted: "border-t-[3px] border-dotted border-chart-kept",
  thin: "border-t border-solid border-fg-icon",
};

type Spot = { x: number; y: number };
const path = (at: readonly Spot[]) =>
  `M${at.map(({ x, y }) => `${x.toFixed(1)} ${y.toFixed(1)}`).join("L")}`;
const area = (at: readonly Spot[]) =>
  `${path(at)}L${at.at(-1)?.x.toFixed(1)} ${HEIGHT}L${at[0]?.x.toFixed(1)} ${HEIGHT}Z`;

export function RunningChart({ days, lines, marks = [] }: RunningChartProps) {
  const colors = useColors();
  const strokes = useStrokes();
  // The card is about this wide; the layout then says it exactly.
  const [width, setWidth] = useState(Math.max(0, useWindowDimensions().width - PAGE_SIDES));
  const x = (day: number) => (days > 1 ? ((day - 1) / (days - 1)) * LAST_X * width : 0);
  const drawn = lines
    .map((line) => ({
      ...line,
      // The month before can be longer.
      at: line.points
        .filter(({ day }) => day <= days)
        .map(({ day, size }) => ({ x: x(day), y: BOTTOM_Y - size * (BOTTOM_Y - TOP_Y) })),
    }))
    .filter(({ at }) => at.length > 0);
  return (
    <View>
      <View className="flex-row flex-wrap gap-x-4 gap-y-1 px-5">
        {lines.map((line) => (
          <Name key={line.id} line={line} />
        ))}
      </View>
      <View
        aria-hidden
        style={{ height: HEIGHT }}
        onLayout={({ nativeEvent }) => setWidth(nativeEvent.layout.width)}
      >
        <Svg width={width} height={HEIGHT} fill="none">
          {drawn.map(({ id, look, at }) =>
            look === "solid" ? (
              <Path key={id} d={area(at)} fill={colors.chart.kept} fillOpacity={0.12} />
            ) : null,
          )}
          {/* The month before goes under the others. */}
          {[...drawn].reverse().map(({ id, look, at }) => (
            <Path
              key={id}
              d={path(at)}
              strokeLinecap="round"
              strokeLinejoin="round"
              {...strokes[look]}
            />
          ))}
        </Svg>
        {drawn.map(({ id, look, at }) =>
          look === "thin" ? null : <End key={id} at={at} look={look} />,
        )}
        <Marks marks={marks} x={x} width={width} />
      </View>
    </View>
  );
}

/** The line in the legend; a screen reader hears all its days here, in one stop. */
function Name({ line }: { line: RunningChartLine }) {
  const spoken = [line.label, ...line.points.map(({ title }) => title)].join(", ");
  return (
    <View accessible aria-label={spoken} className="flex-row items-center gap-2">
      <View className={`w-4 ${KEYS[line.look]}`} />
      <Text className="shrink font-sans text-body-small text-text-secondary">{line.label}</Text>
    </View>
  );
}

/** The dot on this month's last day, or on the booked line's. */
function End({ at, look }: { at: readonly Spot[]; look: "solid" | "dotted" }) {
  const end = at.at(-1);
  if (!end) return null;
  return (
    <View
      // Whole also on the first day, at the card's side.
      style={{ start: Math.max(0, end.x - DOT / 2), top: end.y - DOT / 2 }}
      className={`absolute size-3 rounded-full border-2 ${look === "solid" ? "border-chart-card-tint bg-chart-kept" : "border-chart-kept bg-bg-surface"}`}
    />
  );
}

function Marks({
  marks,
  x,
  width,
}: {
  marks: NonNullable<RunningChartProps["marks"]>;
  x: (day: number) => number;
  width: number;
}) {
  const room = MARK_ROOM * useWindowDimensions().fontScale;
  const strong = marks.filter((mark) => mark.strong);
  const shown = marks.filter(
    (mark) => mark.strong || strong.every((one) => Math.abs(x(one.day) - x(mark.day)) > room),
  );
  return shown.map((mark) => {
    const middle = x(mark.day);
    const isFirst = middle < room / 2;
    const isLast = middle > width - room / 2;
    const place = isFirst
      ? { start: 20 }
      : isLast
        ? { end: 12 }
        : { start: middle - room / 2, width: room };
    return (
      <Text
        key={mark.label}
        style={place}
        className={`absolute bottom-1.5 text-center font-sans text-caption text-text-primary ${mark.strong ? "font-[600]" : "font-[400]"}`}
      >
        {mark.label}
      </Text>
    );
  });
}
