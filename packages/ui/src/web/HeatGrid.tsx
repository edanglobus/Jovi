// Web HeatGrid (design v4 insights): days by hours, darker for more. A table, so each block is read
// with its day and hour.
import { cn } from "./cn";
import { Tooltip } from "./Tooltip";

export type HeatGridProps = {
  /** The hours, the first at the start. */
  columns: readonly string[];
  /** The days; `size` is 0 to 1 against the busiest block, `title` its words. */
  rows: readonly { label: string; cells: readonly { size: number; title: string }[] }[];
};

/** None, then five shades. */
const SHADES = [
  "bg-chart-none",
  "bg-chart-card-tint",
  "bg-chart-busy-2",
  "bg-chart-busy-3",
  "bg-chart-busy-4",
  "bg-chart-kept",
] as const;
const MOST = SHADES.length - 1;

const shadeOf = (size: number) => SHADES[Math.min(MOST, Math.max(0, Math.ceil(size * MOST)))];

/** Every second hour has its words under the grid; all of them head their column. */
const LABEL_STEP = 2;

export function HeatGrid({ columns, rows }: HeatGridProps) {
  return (
    <table className="m-0 w-full table-fixed border-separate border-spacing-0.5 font-sans">
      <thead>
        <tr>
          <td className="w-10 p-0" />
          {columns.map((column) => (
            <th key={column} scope="col" className="relative h-0 p-0">
              <span className="sr-only">{column}</span>
            </th>
          ))}
        </tr>
      </thead>
      <tbody>
        {rows.map((row) => (
          <tr key={row.label}>
            <th
              scope="row"
              className="p-0 text-start text-body-small font-[400] text-text-secondary"
            >
              {row.label}
            </th>
            {row.cells.map((cell) => (
              <Tooltip key={cell.title} words={cell.title} delay={0}>
                <td className="relative p-0">
                  <div className={cn("h-7 rounded-[5px]", shadeOf(cell.size))} />
                  <span className="sr-only">{cell.title}</span>
                </td>
              </Tooltip>
            ))}
          </tr>
        ))}
      </tbody>
      <tfoot aria-hidden="true">
        <tr>
          <td className="p-0" />
          {columns
            .filter((_, index) => index % LABEL_STEP === 0)
            .map((column) => (
              <td
                key={column}
                colSpan={LABEL_STEP}
                className="p-0 pt-1 text-caption font-[400] whitespace-nowrap text-text-secondary"
              >
                {column}
              </td>
            ))}
        </tr>
      </tfoot>
    </table>
  );
}

export type HeatLegendProps = { from: string; to: string };

/** The shades from quiet to busy, at the end of the card's title. */
export function HeatLegend({ from, to }: HeatLegendProps) {
  return (
    <div className="flex items-center gap-1 pt-1 font-sans text-body-small text-text-secondary">
      <span className="me-1">{from}</span>
      {SHADES.map((shade) => (
        <span key={shade} aria-hidden="true" className={cn("size-3.5 rounded-[4px]", shade)} />
      ))}
      <span className="ms-1">{to}</span>
    </div>
  );
}
