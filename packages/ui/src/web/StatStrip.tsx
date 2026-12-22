// Web StatStrip (design v4 web-today): the day's numbers in one card, side by side, fewer in a
// row when narrow.

import { cn } from "./cn";
import { LINE_SHADOW } from "./layer";
import { NEWS_TONES, type NewsTone } from "./news";

export type StatStripItem = {
  label: string;
  value: string;
  /** A short line under the value. */
  line?: string;
  /** Colors the line: good news green, bad news red. The words must say it too. */
  lineTone?: NewsTone;
};

export type StatStripProps = { items: readonly StatStripItem[] };

export function StatStrip({ items }: StatStripProps) {
  // One column when very narrow, then two by two, then all in one line.
  return (
    <div
      className={cn(
        "@container m-0 box-border rounded-sheet border border-border-default bg-bg-surface font-sans",
        LINE_SHADOW,
      )}
    >
      <dl className="m-0 grid gap-x-6 gap-y-4 px-4 py-4 @min-[280px]:grid-cols-2 @min-[400px]:px-6 @min-[640px]:auto-cols-fr @min-[640px]:grid-flow-col @min-[640px]:grid-cols-none">
        {items.map((item) => (
          <div key={item.label} className="min-w-0">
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
          </div>
        ))}
      </dl>
    </div>
  );
}
