// Web BarList: rows with a value and a bar each, inside a ChartCard. The highest bar is ink.
import { useId } from "react";
import { Avatar } from "./Avatar";
import { barPercent, barTone, ChartLink, type ChartLinkRender } from "./ChartLink";
import { cn } from "./cn";

export type BarListRow = {
  id: string;
  label: string;
  /** A short line under the label. */
  line?: string;
  /** A person's name: their Avatar before the label. */
  avatar?: string;
  /** The bar in words, as "$7,540". */
  value: string;
  /** The bar's length, 0 to 1. */
  size: number;
  /** Makes the row a link; `name` is read aloud. */
  href?: string;
  name?: string;
};

export type BarListProps = { rows: readonly BarListRow[]; render?: ChartLinkRender };

export function BarList({ rows, render }: BarListProps) {
  const listId = useId();
  const highest = Math.max(0, ...rows.map((row) => row.size));
  const top = highest > 0 ? rows.findIndex((row) => row.size === highest) : -1;
  return (
    <ul className="m-0 flex list-none flex-col gap-1 p-0 font-sans">
      {rows.map((row, index) => {
        const wordsId = `${listId}-${index}`;
        return (
          <li key={row.id} className="m-0">
            <ChartLink
              href={row.href}
              name={row.name}
              describedBy={`${wordsId}-line ${wordsId}-value`}
              render={render}
              // Out by its own padding, so the words line up with the card's title.
              className="-mx-2 flex items-center gap-3 px-2 py-1.5"
            >
              {/* The label already says the name. */}
              {row.avatar ? (
                <span aria-hidden="true" className="flex">
                  <Avatar name={row.avatar} />
                </span>
              ) : null}
              <div className="flex min-w-0 flex-1 flex-col gap-1.5">
                <div className="flex items-baseline justify-between gap-4">
                  <span className="flex min-w-0 flex-col">
                    <span
                      title={row.label}
                      className="truncate text-body-small font-[500] text-text-primary"
                    >
                      {row.label}
                    </span>
                    {row.line ? (
                      <span
                        id={`${wordsId}-line`}
                        className="truncate text-caption font-[400] text-text-tertiary"
                      >
                        {row.line}
                      </span>
                    ) : null}
                  </span>
                  <span
                    id={`${wordsId}-value`}
                    title={row.value}
                    className="max-w-[70%] shrink-0 truncate text-end text-body-small font-[500] text-text-primary tabular-nums"
                  >
                    {row.value}
                  </span>
                </div>
                <div aria-hidden="true" className="h-2 rounded-full bg-bg-selected">
                  <div
                    className={cn("h-full rounded-full", barTone(index === top))}
                    style={{ width: barPercent(row.size) }}
                  />
                </div>
              </div>
            </ChartLink>
          </li>
        );
      })}
    </ul>
  );
}
