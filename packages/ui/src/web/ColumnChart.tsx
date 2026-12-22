// Web ColumnChart: upright bars with a short label under each, inside a ChartCard.
import { useId } from "react";
import { barPercent, barTone, ChartLink, type ChartLinkRender } from "./ChartLink";
import { cn } from "./cn";

export type ColumnChartColumn = {
  id: string;
  /** Under the bar, as "Sat". */
  label: string;
  /** The bar in words, as "Sat · $4,210 · 9 jobs": on hover and read aloud. */
  title: string;
  /** The bar's height, 0 to 1. */
  size: number;
  /** The one bar in ink: the highest, or the one asked for. */
  top: boolean;
  /** Makes the column a link; `name` is read aloud, then `title`. */
  href?: string;
  name?: string;
};

export type ColumnChartProps = {
  columns: readonly ColumnChartColumn[];
  render?: ChartLinkRender;
};

/** More columns than this show every second label when the chart is narrow, the top one too. */
const ALL_LABELS = 7;

export function ColumnChart({ columns, render }: ColumnChartProps) {
  const chartId = useId();
  const crowded = columns.length > ALL_LABELS;
  const keep =
    Math.max(
      0,
      columns.findIndex((column) => column.top),
    ) % 2;
  return (
    <ul className="@container m-0 flex list-none p-0 font-sans">
      {columns.map((column, index) => {
        const titleId = `${chartId}-${index}`;
        return (
          // relative: keeps the hidden words inside the column, so they never widen the page.
          <li key={column.id} className="relative m-0 min-w-0 flex-1">
            <ChartLink
              href={column.href}
              name={column.name}
              describedBy={titleId}
              render={render}
              className="flex flex-col gap-2 pt-1"
            >
              <div className="flex h-[120px] items-end px-0.5 border-0 border-b border-solid border-border-default">
                <div
                  title={column.title}
                  className={cn("mx-auto w-full max-w-12 rounded-t-[4px]", barTone(column.top))}
                  style={{ height: barPercent(column.size) }}
                />
              </div>
              <span
                aria-hidden="true"
                className={cn(
                  "flex justify-center whitespace-nowrap text-caption",
                  column.top ? "text-text-primary" : "font-[400] text-text-tertiary",
                  crowded && index % 2 !== keep && "@max-[480px]:invisible",
                )}
              >
                {column.label}
              </span>
              <span id={titleId} className="sr-only">
                {column.title}
              </span>
            </ChartLink>
          </li>
        );
      })}
    </ul>
  );
}
