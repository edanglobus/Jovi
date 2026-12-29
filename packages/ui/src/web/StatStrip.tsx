// Web StatStrip (design v4 web-today): the day's numbers in one card, side by side, fewer in a
// row when narrow.

import { barPercent } from "./ChartLink";
import { cn } from "./cn";
import { FLAT, LINE_SHADOW } from "./layer";

export type StatStripBar = {
  /** 0 to 1. */
  size: number;
  /** The bar in words, as "November: $21,935": read aloud. */
  title: string;
  /** The one in full blue: the number shown. */
  top?: boolean;
};

export type StatStripItem = {
  label: string;
  value: string;
  /** A short line under the value. */
  line?: string;
  /** The months behind the number as small bars (design v4 insights). */
  bars?: readonly StatStripBar[];
};

export type StatStripProps = {
  items: readonly StatStripItem[];
  /** Lines between the numbers (design v4 insights); numbers with bars always have them. */
  divided?: boolean;
};

export function StatStrip({ items, divided = false }: StatStripProps) {
  const drawn = divided || items.some((item) => item.bars);
  // One column when very narrow, then two by two, then all in one line.
  return (
    <div
      className={cn(
        "@container m-0 box-border rounded-sheet border border-border-default font-sans",
        LINE_SHADOW,
        FLAT,
        drawn ? "overflow-clip" : "bg-bg-card",
      )}
    >
      <dl
        className={
          drawn
            ? // The gaps show the gray behind them: the lines between the numbers.
              "m-0 grid gap-px bg-border-default @min-[440px]:grid-cols-2 @min-[880px]:grid-cols-4"
            : "m-0 grid gap-x-6 gap-y-4 px-4 py-4 @min-[300px]:grid-cols-2 @min-[400px]:px-6 @min-[640px]:auto-cols-fr @min-[640px]:grid-flow-col @min-[640px]:grid-cols-none"
        }
      >
        {items.map((item) => (
          <div
            key={item.label}
            className={
              drawn
                ? cn(
                    "min-w-0 bg-bg-card px-4 py-5 flat:bg-bg-hover flat:phone:bg-bg-card @min-[340px]:px-6",
                    item.bars && "grid grid-cols-[minmax(0,1fr)_auto] content-start gap-x-2",
                  )
                : "min-w-0"
            }
          >
            <dt className="m-0 text-body-small text-text-tertiary">{item.label}</dt>
            <dd
              title={item.value}
              // Two by two on a phone, half of an amount would be missing; the drawn ones have a full line.
              className={cn(
                "m-0 mt-0.5 text-heading-2 text-text-primary tabular-nums",
                drawn ? "truncate" : "[overflow-wrap:anywhere]",
              )}
            >
              {item.value}
            </dd>
            {item.line ? (
              <dd className="m-0 text-body-small text-text-tertiary">{item.line}</dd>
            ) : null}
            {item.bars ? <Bars bars={item.bars} /> : null}
          </div>
        ))}
      </dl>
    </div>
  );
}

function Bars({ bars }: { bars: readonly StatStripBar[] }) {
  return (
    // relative: keeps the hidden words inside the card, so they never widen the page.
    <dd className="relative col-start-2 row-span-3 row-start-1 m-0 self-end">
      <span aria-hidden="true" className="flex h-9 items-end gap-[3px]">
        {bars.map((bar) => (
          <span
            key={bar.title}
            className={cn("w-1.5 rounded-[2px]", bar.top ? "bg-chart-kept" : "bg-chart-parts")}
            style={{ height: barPercent(bar.size) }}
          />
        ))}
      </span>
      <ul className="sr-only">
        {bars.map((bar) => (
          <li key={bar.title}>{bar.title}</li>
        ))}
      </ul>
    </dd>
  );
}
