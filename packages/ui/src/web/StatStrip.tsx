// Web StatStrip (design v4 web-today): the day's numbers in one card, side by side, fewer in a
// row when narrow.

import { barPercent } from "./ChartLink";
import { cn } from "./cn";
import { LINE_SHADOW } from "./layer";
import { NEWS_TONES, type NewsTone } from "./news";

export type StatStripBar = {
  /** 0 to 1. */
  size: number;
  /** The one in full blue: the number shown. */
  top?: boolean;
};

export type StatStripItem = {
  label: string;
  value: string;
  /** A short line under the value. */
  line?: string;
  /** Colors the line: good news green, bad news red. The words must say it too. */
  lineTone?: NewsTone;
  /** The months behind the number as small bars, never read aloud (design v4 insights). */
  bars?: readonly StatStripBar[];
};

export type StatStripProps = { items: readonly StatStripItem[] };

export function StatStrip({ items }: StatStripProps) {
  const drawn = items.some((item) => item.bars);
  // One column when very narrow, then two by two, then all in one line.
  return (
    <div
      className={cn(
        "@container m-0 box-border rounded-sheet border border-border-default bg-bg-surface font-sans",
        LINE_SHADOW,
        drawn && "overflow-clip",
      )}
    >
      <dl
        className={
          drawn
            ? // The gaps show the gray behind them: the lines between the numbers.
              "m-0 grid gap-px bg-border-default @min-[440px]:grid-cols-2 @min-[880px]:grid-cols-4"
            : "m-0 grid gap-x-6 gap-y-4 px-4 py-4 @min-[280px]:grid-cols-2 @min-[400px]:px-6 @min-[640px]:auto-cols-fr @min-[640px]:grid-flow-col @min-[640px]:grid-cols-none"
        }
      >
        {items.map((item) => (
          <div
            key={item.label}
            className={
              drawn
                ? "grid min-w-0 grid-cols-[minmax(0,1fr)_auto] content-start gap-x-2 bg-bg-surface px-4 py-5 @min-[340px]:px-6"
                : "min-w-0"
            }
          >
            <dt className="m-0 text-body-small text-text-tertiary">{item.label}</dt>
            <dd
              title={item.value}
              className="m-0 mt-0.5 truncate text-heading-2 text-text-primary tabular-nums"
            >
              {item.value}
            </dd>
            {item.line ? (
              <dd
                className={cn(
                  "m-0 text-body-small",
                  item.lineTone ? NEWS_TONES[item.lineTone] : "text-text-tertiary",
                )}
              >
                {item.line}
              </dd>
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
    <dd
      aria-hidden="true"
      className="col-start-2 row-span-3 row-start-1 m-0 flex h-9 items-end gap-[3px] self-end"
    >
      {bars.map((bar, index) => (
        <span
          // biome-ignore lint/suspicious/noArrayIndexKey: a fixed row of months
          key={index}
          className={cn("w-1.5 rounded-[2px]", bar.top ? "bg-chart-kept" : "bg-chart-parts")}
          style={{ height: barPercent(bar.size) }}
        />
      ))}
    </dd>
  );
}
