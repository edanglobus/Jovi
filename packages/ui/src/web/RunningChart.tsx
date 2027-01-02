// Web RunningChart (design v4 insights): running totals by day as lines, along the bottom of the
// tinted ChartCard. Every amount is also in a hidden table, for screen readers.
import { cn } from "./cn";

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
  /** Heads the days in the hidden table, as "Day". */
  dayLabel?: string;
};

// In percent of the drawing: the last day leaves room for its dot, the lowest value for the words.
const LAST_X = 95;
const TOP_Y = 8;
const BOTTOM_Y = 80;
/** Two marks closer than this would touch on a phone. */
const MARK_ROOM = 22;

const LOOKS: Record<RunningChartLine["look"], string> = {
  solid: "stroke-chart-kept [stroke-width:2.5]",
  dotted: "stroke-chart-kept [stroke-dasharray:0.1_5] [stroke-width:2.5]",
  thin: "stroke-fg-icon [stroke-width:1.25]",
};

/** The same looks in the legend. */
const KEYS: Record<RunningChartLine["look"], string> = {
  solid: "rounded-full border-t-[3px] border-solid border-chart-kept",
  dotted: "border-t-[3px] border-dotted border-chart-kept",
  thin: "border-t border-solid border-fg-icon",
};

export function RunningChart({ days, lines, marks = [], dayLabel }: RunningChartProps) {
  const x = (day: number) => (days > 1 ? ((day - 1) / (days - 1)) * LAST_X : 0);
  const y = (size: number) => BOTTOM_Y - size * (BOTTOM_Y - TOP_Y);
  const drawn = lines
    .map((line) => ({
      ...line,
      // The month before can be longer.
      at: line.points
        .filter((point) => point.day <= days)
        .map((point) => ({ x: x(point.day), y: y(point.size) })),
    }))
    .filter((line) => line.at.length > 0);
  // The dots sit on this month's last day and the booked line's last.
  const ends = drawn.filter((line) => line.look !== "thin");
  return (
    <div className="relative mt-auto flex flex-col gap-3 font-sans">
      <Legend lines={lines} />
      {/* Time runs left to right in every language here, as the drawing does. */}
      <div aria-hidden="true" dir="ltr" className="relative h-[168px]">
        <svg
          aria-hidden="true"
          className="absolute inset-0 size-full"
          viewBox="0 0 100 100"
          preserveAspectRatio="none"
          fill="none"
          strokeLinecap="round"
          strokeLinejoin="round"
          focusable="false"
        >
          {drawn.map((line) =>
            line.look === "solid" ? (
              <path key={line.id} className="fill-chart-kept/12" d={area(line.at)} />
            ) : null,
          )}
          {/* The month before goes under the others. */}
          {[...drawn].reverse().map((line) => (
            <path
              key={line.id}
              className={LOOKS[line.look]}
              vectorEffect="non-scaling-stroke"
              d={path(line.at)}
            />
          ))}
        </svg>
        {ends.map((line) => {
          const end = line.at.at(-1);
          return end ? (
            <span
              key={line.id}
              className={cn(
                "absolute box-border size-3 -translate-1/2 rounded-full border-2 border-solid",
                line.look === "solid"
                  ? "border-chart-card-tint bg-chart-kept"
                  : "border-chart-kept bg-bg-surface",
              )}
              style={{ insetInlineStart: `max(6px, ${end.x}%)`, top: `${end.y}%` }}
            />
          ) : null;
        })}
        <Marks marks={marks} x={x} />
      </div>
      <Amounts lines={lines} dayLabel={dayLabel} />
    </div>
  );
}

type Spot = { x: number; y: number };

const spot = (one: Spot) => `${one.x.toFixed(2)} ${one.y.toFixed(2)}`;
const path = (at: Spot[]) => `M${at.map(spot).join("L")}`;
const area = (at: Spot[]) =>
  `${path(at)}L${at.at(-1)?.x.toFixed(2)} 100L${at[0]?.x.toFixed(2)} 100Z`;

function Legend({ lines }: { lines: readonly RunningChartLine[] }) {
  return (
    <div className="flex flex-wrap gap-x-4 gap-y-1 px-4 text-body-small text-text-secondary @min-[340px]:px-7">
      {lines.map((line) => (
        <span key={line.id} className="inline-flex items-center gap-2">
          <span aria-hidden="true" className={cn("w-4 border-0", KEYS[line.look])} />
          <span>{line.label}</span>
        </span>
      ))}
    </div>
  );
}

function Marks({
  marks,
  x,
}: {
  marks: NonNullable<RunningChartProps["marks"]>;
  x: (day: number) => number;
}) {
  const strong = marks.filter((mark) => mark.strong);
  const shown = marks.filter(
    (mark) => mark.strong || strong.every((one) => Math.abs(x(one.day) - x(mark.day)) > MARK_ROOM),
  );
  return shown.map((mark) => {
    const left = x(mark.day);
    const place =
      left < MARK_ROOM / 2
        ? "start-4 @min-[340px]:start-7"
        : left > 100 - MARK_ROOM / 2
          ? "end-3"
          : "-translate-x-1/2";
    return (
      <span
        key={mark.label}
        className={cn(
          "absolute bottom-2 whitespace-nowrap text-caption text-text-primary",
          mark.strong ? "font-[600]" : "font-[400]",
          place,
        )}
        style={place === "-translate-x-1/2" ? { insetInlineStart: `${left}%` } : undefined}
      >
        {mark.label}
      </span>
    );
  });
}

/** A row per day, a column per line. */
function Amounts({
  lines,
  dayLabel,
}: {
  lines: readonly RunningChartLine[];
  dayLabel: string | undefined;
}) {
  const last = Math.max(0, ...lines.flatMap((line) => line.points.map((point) => point.day)));
  if (last === 0) return null;
  return (
    <div className="sr-only">
      <table>
        <thead>
          <tr>
            <th scope="col">{dayLabel}</th>
            {lines.map((line) => (
              <th key={line.id} scope="col">
                {line.label}
              </th>
            ))}
          </tr>
        </thead>
        <tbody>
          {Array.from({ length: last }, (_, index) => index + 1).map((day) => (
            <tr key={day}>
              <th scope="row">{day}</th>
              {lines.map((line) => (
                <td key={line.id}>{line.points.find((point) => point.day === day)?.title}</td>
              ))}
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  );
}
