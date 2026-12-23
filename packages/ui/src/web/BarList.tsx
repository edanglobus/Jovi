// Web BarList (design v4 insights): rows with a value and a bar under it, inside a ChartCard.
import { useId } from "react";
import { Avatar } from "./Avatar";
import { barPercent, barTone, ChartLink, type ChartLinkRender } from "./ChartLink";
import { cn } from "./cn";

export type BarListRow = {
  id: string;
  label: string;
  /** A short line beside the label, as "40 jobs, $123 each". */
  line?: string;
  /** Read aloud in place of `line`, when that is a bare number. */
  lineWords?: string;
  /** A person's name: their Avatar before the label. */
  avatar?: string;
  /** The bar in words, as "$7,540". */
  value: string;
  /** The bar's length, 0 to 1; left out, the row has no bar. */
  size?: number;
  /** Makes the row a link; `name` is read aloud. */
  href?: string;
  name?: string;
};

export type BarListProps = {
  rows: readonly BarListRow[];
  /** The id of the row with the full blue bar; null for none. Left out: the longest one. */
  top?: string | null;
  /** The line goes under the label. */
  lineBelow?: boolean;
  render?: ChartLinkRender;
};

/** The first row with the longest bar; null when every bar is empty. */
function longest(rows: readonly BarListRow[]): string | null {
  const size = Math.max(0, ...rows.map((row) => row.size ?? 0));
  return size > 0 ? (rows.find((row) => row.size === size)?.id ?? null) : null;
}

export function BarList({ rows, top, lineBelow = false, render }: BarListProps) {
  const listId = useId();
  const solid = top === undefined ? longest(rows) : top;
  return (
    <ul className="m-0 flex list-none flex-col p-0 font-sans">
      {rows.map((row, index) => (
        <li key={row.id} className="m-0 border-0 border-t border-solid border-border-default">
          <Row
            row={row}
            wordsId={`${listId}-${index}`}
            solid={row.id === solid}
            lineBelow={lineBelow}
            render={render}
          />
        </li>
      ))}
    </ul>
  );
}

function Row({
  row,
  wordsId,
  solid,
  lineBelow,
  render,
}: {
  row: BarListRow;
  wordsId: string;
  solid: boolean;
  lineBelow: boolean;
  render: ChartLinkRender | undefined;
}) {
  return (
    <ChartLink
      href={row.href}
      name={row.name}
      describedBy={`${wordsId}-line ${wordsId}-value`}
      render={render}
      // Out by its own padding, so the words line up with the card's title.
      className={cn("-mx-2 flex items-center gap-3 px-2", lineBelow ? "py-3" : "py-2.5")}
    >
      {/* The label already says the name. */}
      {row.avatar ? (
        <span aria-hidden="true" className="flex">
          <Avatar name={row.avatar} />
        </span>
      ) : null}
      <div className="flex min-w-0 flex-1 flex-col gap-1.5">
        <div
          className={cn(
            "flex justify-between gap-4",
            lineBelow ? "items-center" : "items-baseline",
          )}
        >
          <span
            className={cn(
              "relative flex min-w-0 wrap-anywhere",
              lineBelow ? "flex-col" : "flex-wrap items-baseline gap-x-2",
            )}
          >
            <span className="text-body-small font-[500] text-text-primary">{row.label}</span>
            {row.line ? <Line id={`${wordsId}-line`} row={row} /> : null}
          </span>
          <span
            id={`${wordsId}-value`}
            title={row.value}
            className="max-w-[70%] shrink-0 truncate text-end text-body-small font-[500] text-text-primary tabular-nums"
          >
            {row.value}
          </span>
        </div>
        {row.size === undefined ? null : (
          <div aria-hidden="true" className="h-1.5">
            <div
              className={cn("h-full rounded-[2px]", barTone(solid))}
              style={{ width: barPercent(row.size) }}
            />
          </div>
        )}
      </div>
    </ChartLink>
  );
}

function Line({ id, row }: { id: string; row: BarListRow }) {
  const look = "text-body-small text-text-tertiary";
  if (!row.lineWords) {
    return (
      <span id={id} className={look}>
        {row.line}
      </span>
    );
  }
  return (
    <>
      <span aria-hidden="true" className={look}>
        {row.line}
      </span>
      <span id={id} className="sr-only">
        {row.lineWords}
      </span>
    </>
  );
}
