// Web OutlineChart (design/v4/empty-states/web-insights.png): the shape of a chart that has nothing
// to show yet, in a ChartCard. Still, and silent to screen readers, as `OutlineRows`.
import { cn } from "./cn";
import { OUTLINE_FADE } from "./OutlineRows";

export type OutlineChartProps = {
  /** bars: a list with a bar under each name. grid: days by hours. line: for the tinted card's bottom. */
  look: "bars" | "grid" | "line";
};

const NAMES = ["w-[23%]", "w-[18%]", "w-[27%]", "w-[15%]"];
const BARS = ["w-[92%]", "w-[70%]", "w-[48%]", "w-[30%]"];
const GRID_ROWS = ["a", "b", "c", "d", "e"];
const GRID_COLUMNS = ["a", "b", "c", "d", "e", "f", "g", "h", "i", "j", "k", "l"];

export function OutlineChart({ look }: OutlineChartProps) {
  if (look === "line") {
    return (
      <svg
        aria-hidden="true"
        focusable="false"
        className="mt-auto block h-28 w-full"
        viewBox="0 0 100 100"
        preserveAspectRatio="none"
        fill="none"
        strokeLinecap="round"
      >
        <path
          d="M0 96C30 94 45 70 62 50S88 14 100 6"
          className="stroke-chart-kept/45 [stroke-dasharray:0.1_9] [stroke-width:3.5]"
          vectorEffect="non-scaling-stroke"
        />
      </svg>
    );
  }
  if (look === "grid") {
    return (
      <div aria-hidden="true" className="flex flex-col gap-1">
        {GRID_ROWS.map((row) => (
          <div key={row} className="flex gap-1">
            {GRID_COLUMNS.map((column) => (
              <span key={column} className="h-5 flex-1 rounded-[5px] bg-bg-selected" />
            ))}
          </div>
        ))}
      </div>
    );
  }
  return (
    <div aria-hidden="true" className="flex flex-col gap-5">
      {OUTLINE_FADE.map((opacity, index) => (
        <div key={opacity} className="flex flex-col gap-2" style={{ opacity }}>
          <span className={cn("h-[9px] rounded-full bg-border-default", NAMES[index])} />
          <span className={cn("h-[9px] rounded-full bg-bg-selected", BARS[index])} />
        </div>
      ))}
    </div>
  );
}
