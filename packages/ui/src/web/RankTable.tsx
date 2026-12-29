// Web RankTable (design v4 insights): a few people or things next to each other, inside a
// ChartCard, with the best number of a column marked. For a list to work in, use DataTable.
import { cloneElement } from "react";
import { Avatar } from "./Avatar";
import { barPercent, barTone, type ChartLinkRender } from "./ChartLink";
import { cn } from "./cn";
import { ROW_HOVER } from "./layer";

export type RankTableCell = {
  text: string;
  /** Marked in blue: the best of its column, or the number the title names. */
  marked?: boolean;
  /** Read aloud after a marked number, as "best". */
  markWords?: string;
  /** A bar before the text, 0 to 1. */
  size?: number;
  /** A calm number: what the others have. */
  quiet?: boolean;
};

export type RankTableRow = {
  id: string;
  label: string;
  /** A short line under the label. */
  line?: string;
  /** A person's name: their Avatar before the label. */
  avatar?: string;
  /** Makes the whole row a link; `name` is read aloud in place of the label. */
  href?: string;
  name?: string;
  cells: readonly RankTableCell[];
};

export type RankTableProps = {
  /** The first heads the labels, then one per cell. */
  columns: readonly string[];
  rows: readonly RankTableRow[];
  /** On a phone the name goes over its numbers, for three long ones; four always do. */
  nameOnTop?: boolean;
  render?: ChartLinkRender;
};

/** With this many numbers a row goes in two lines on a phone: the name, then its numbers. */
const MANY_CELLS = 4;

const LINE = "border-0 border-t border-solid border-border-default";

export function RankTable({ columns, rows, nameOnTop = false, render }: RankTableProps) {
  const isFour = columns.length - 1 >= MANY_CELLS;
  const many = isFour || nameOnTop;
  const bars = rows.some((row) => row.cells.some((cell) => cell.size !== undefined));
  const line = cn(
    many && "@max-[460px]:grid",
    isFour && "@max-[460px]:grid-cols-4",
    // A count, then "September 2025" and an amount.
    nameOnTop && "@max-[460px]:grid-cols-[1fr_2.4fr_2fr]",
  );
  const [first, ...numbers] = columns;
  return (
    <table className="m-0 w-full border-collapse font-sans">
      <thead>
        <tr className={line}>
          <th scope="col" className={cn(HEAD, "text-start", many && "@max-[460px]:col-span-full")}>
            {first}
          </th>
          {numbers.map((column, index) => (
            <th
              key={column}
              scope="col"
              className={cn(HEAD, "ps-3 text-end", bars && index === 0 && "text-start")}
            >
              {column}
            </th>
          ))}
        </tr>
      </thead>
      <tbody>
        {rows.map((row) => (
          <tr
            key={row.id}
            // The link covers its row.
            className={cn("relative", LINE, row.href && ROW_HOVER, line)}
          >
            <th
              scope="row"
              className={cn(
                "py-2.5 ps-0 pe-0 text-start align-middle font-[400]",
                bars && "w-[34%]",
                many && "@max-[460px]:col-span-full @max-[460px]:pb-0",
              )}
            >
              <Name row={row} render={render} />
            </th>
            {row.cells.map((cell, index) => (
              <td key={columns[index + 1]} className="py-2.5 ps-3 pe-0 text-end align-middle">
                <Cell cell={cell} />
              </td>
            ))}
          </tr>
        ))}
      </tbody>
    </table>
  );
}

const HEAD =
  "pt-0 pb-2 ps-0 pe-0 align-bottom text-[11px] leading-4 font-[500] tracking-[0.04em] whitespace-nowrap uppercase text-text-tertiary look:text-caption look:tracking-normal look:normal-case";

function Name({ row, render }: { row: RankTableRow; render: ChartLinkRender | undefined }) {
  return (
    <div className="flex items-center gap-3">
      {/* The label already says the name. */}
      {row.avatar ? (
        <span aria-hidden="true" className="flex">
          <Avatar name={row.avatar} />
        </span>
      ) : null}
      <div className="min-w-0 wrap-anywhere">
        <RowLink row={row} render={render} />
        {row.line ? (
          <p className="m-0 text-caption font-[400] text-text-tertiary">{row.line}</p>
        ) : null}
      </div>
    </div>
  );
}

function RowLink({ row, render }: { row: RankTableRow; render: ChartLinkRender | undefined }) {
  const look = "text-body leading-[22px] font-[500] text-text-primary";
  if (row.href === undefined) return <span className={look}>{row.label}</span>;
  const props = {
    href: row.href,
    ...(row.name !== undefined && { "aria-label": row.name }),
    className: cn(
      look,
      "no-underline outline-none after:absolute after:inset-0 after:rounded-control focus-visible:after:ring-4 focus-visible:after:ring-focus-ring",
    ),
    children: row.label,
  };
  return render ? cloneElement(render, props) : <a {...props} />;
}

/** Nothing here is `relative`: it would sit above the row's link and take its clicks. */
function Cell({ cell }: { cell: RankTableCell }) {
  const { text, marked, markWords, size, quiet } = cell;
  const number = (
    <span
      className={cn(
        "text-body tabular-nums",
        marked
          ? // Out by its own padding, so the numbers stay in line.
            "-me-2 rounded-control bg-status-info-bg px-2 py-0.5 font-[600] text-chart-best"
          : cn("font-[500]", quiet ? "text-text-tertiary" : "text-text-primary"),
      )}
    >
      {text}
    </span>
  );
  const words = marked && markWords ? <span className="sr-only">{markWords}</span> : null;
  if (size === undefined) {
    return (
      <span className="whitespace-nowrap">
        {number}
        {words}
      </span>
    );
  }
  return (
    <span className="flex items-center gap-3 whitespace-nowrap">
      <span aria-hidden="true" className="h-2 min-w-4 flex-1">
        <span
          className={cn("block h-full rounded-[3px]", barTone(true))}
          style={{ width: barPercent(size) }}
        />
      </span>
      {number}
      {words}
    </span>
  );
}
