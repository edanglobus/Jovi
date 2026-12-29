// Web ColumnChart (design v4 insights): upright stacked columns over a scale, a short label under
// each, inside a ChartCard. A column's numbers show on hover and focus.
import { useId } from "react";
import {
  barPercent,
  CHART_TONES,
  ChartLink,
  type ChartLinkRender,
  type ChartTone,
} from "./ChartLink";
import { cn } from "./cn";
import { FLOAT_SHADOW } from "./layer";

export type ColumnChartPart = {
  tone: ChartTone;
  size: number;
  /** What the part counts, drawn inside it; a part too low for it has none. `title` says it aloud. */
  number?: string;
};

export type ColumnChartColumn = {
  id: string;
  /** Under the bar, as "Sat". */
  label: string;
  /** The bar in words, as "Sat · $4,210 · 9 jobs": on hover and read aloud. */
  title: string;
  /** The one with the strong label: the month shown. */
  top: boolean;
  /** The bar's pieces, the first at the bottom; sizes 0 to 1 of the scale. */
  parts: readonly ColumnChartPart[];
  /** The words of `title` as a small table, shown on hover and focus; the keyboard reaches it. */
  tip?: { title: string; rows: readonly { label: string; value: string }[] };
  /** Makes the column a link; `name` is read aloud, then `title`. */
  href?: string;
  name?: string;
};

export type ColumnChartProps = {
  columns: readonly ColumnChartColumn[];
  /** Lines behind the bars, each named at the start, as "$24K" at 1; [] for none. */
  scale: readonly { label: string; size: number }[];
  render?: ChartLinkRender;
};

const PLOT = "h-[180px] @min-[520px]:h-[230px]";
/** The lowest part a line of words fits in, on the lower plot. */
const NUMBER_SIZE = 0.12;

export function ColumnChart({ columns, scale, render }: ColumnChartProps) {
  const chartId = useId();
  return (
    <div className="@container mt-auto font-sans">
      <div className="flex gap-2 pt-2">
        {/* The columns say their own numbers. */}
        {scale.length > 0 ? (
          <div aria-hidden="true" className={cn("relative w-9 shrink-0", PLOT)}>
            {scale.map((line) => (
              <span
                key={line.label}
                className="absolute start-0 translate-y-1/2 text-caption font-[400] text-text-tertiary"
                style={{ bottom: barPercent(line.size) }}
              >
                {line.label}
              </span>
            ))}
          </div>
        ) : null}
        <div className="relative min-w-0 flex-1">
          <div aria-hidden="true" className={cn("absolute inset-x-0 top-0", PLOT)}>
            {scale.map((line) => (
              <div
                key={line.label}
                className={cn(
                  "absolute inset-x-0 border-0 border-t border-solid",
                  line.size === 0 ? "border-border-strong" : "border-bg-selected",
                )}
                style={{ bottom: barPercent(line.size) }}
              />
            ))}
          </div>
          <ul className="relative m-0 flex list-none p-0">
            {columns.map((column, index) => (
              <Column
                key={column.id}
                column={column}
                titleId={`${chartId}-${index}`}
                // Opens to the side with more room, so it never leaves the card.
                tipAt={index < columns.length / 2 ? "after" : "before"}
                render={render}
              />
            ))}
          </ul>
        </div>
      </div>
    </div>
  );
}

function Column({
  column,
  titleId,
  tipAt,
  render,
}: {
  column: ColumnChartColumn;
  titleId: string;
  tipAt: "before" | "after";
  render: ChartLinkRender | undefined;
}) {
  return (
    <li className="group relative m-0 min-w-0 flex-1">
      <ChartLink
        href={column.href}
        name={column.name}
        describedBy={titleId}
        focusable={column.tip !== undefined}
        render={render}
        className="flex flex-col gap-2 hover:bg-transparent! flat:hover:bg-transparent!"
      >
        <div
          className={cn(
            "mx-auto flex w-full max-w-14 flex-col-reverse items-center rounded-t-control group-hover:bg-bg-hover flat:group-hover:bg-bg-selected",
            PLOT,
          )}
        >
          {column.parts.map((part) =>
            part.size > 0 ? (
              <div
                key={part.tone}
                className={cn(
                  // The clear top edge is the gap between two parts.
                  "box-border w-3/5 max-w-10 rounded-[5px] border-0 border-t-2 border-solid border-transparent bg-clip-padding",
                  CHART_TONES[part.tone],
                )}
                style={{ height: `${(part.size * 100).toFixed(2)}%` }}
              >
                {part.number !== undefined && part.size >= NUMBER_SIZE ? (
                  <span
                    aria-hidden="true"
                    className="flex h-full items-center justify-center text-caption font-[600] text-text-primary tabular-nums"
                  >
                    {part.number}
                  </span>
                ) : null}
              </div>
            ) : null,
          )}
        </div>
        <span
          aria-hidden="true"
          className={cn(
            "text-center text-caption",
            column.top ? "font-[600] text-text-primary" : "font-[400] text-text-tertiary",
          )}
        >
          {column.label}
        </span>
        <span id={titleId} className="sr-only">
          {column.title}
        </span>
      </ChartLink>
      {column.tip ? <Tip tip={column.tip} at={tipAt} /> : null}
    </li>
  );
}

/** The column's numbers beside it; the hidden words already say them. */
function Tip({ tip, at }: { tip: NonNullable<ColumnChartColumn["tip"]>; at: "before" | "after" }) {
  return (
    <div
      aria-hidden="true"
      className={cn(
        "pointer-events-none absolute top-3 z-10 hidden w-max rounded-control bg-text-primary px-3 py-2.5 text-caption text-text-on-action group-hover:block group-has-focus-visible:block",
        at === "after" ? "start-full" : "end-full",
        FLOAT_SHADOW,
      )}
    >
      <p className="m-0 mb-1 font-[600]">{tip.title}</p>
      {tip.rows.map((row) => (
        <p key={row.label} className="m-0 flex justify-between gap-5">
          <span className="font-[400] opacity-80">{row.label}</span>
          <span className="font-[600] tabular-nums">{row.value}</span>
        </p>
      ))}
    </div>
  );
}
