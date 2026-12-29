// Web CompareTable (spec 2026-12-27-2350): the same numbers of two things side by side, and how they differ.
import { cn } from "./cn";
import { FLAT, LINE_SHADOW } from "./layer";
import { NEWS_TONES, type NewsTone } from "./news";

export type CompareTableCell = {
  text: string;
  /** Good news green, bad news red. The words must say it too, like "+42%". */
  tone?: NewsTone;
};

export type CompareTableProps = {
  /** Read aloud: what is compared. */
  label: string;
  /** A name per column after the first, like two months and "Difference". */
  columns: readonly { id: string; title: string; line?: string | null }[];
  /** One cell per column. */
  rows: readonly { id: string; label: string; cells: readonly CompareTableCell[] }[];
  /** A calm line under the rows. */
  note?: string | null;
};

const EDGE = "px-4 first:ps-4 @min-[560px]:first:ps-6 @min-[560px]:last:pe-6";

export function CompareTable({ label, columns, rows, note }: CompareTableProps) {
  return (
    <div
      className={cn(
        "@container box-border overflow-clip rounded-sheet border border-solid border-border-default bg-bg-card font-sans",
        LINE_SHADOW,
        FLAT,
      )}
    >
      <table aria-label={label} className="w-full table-fixed border-collapse">
        <thead>
          <tr className="bg-bg-selected align-top flat:bg-transparent">
            <td className={cn("py-3.5", EDGE)} />
            {columns.map(({ id, title, line }) => (
              <th key={id} scope="col" className={cn("py-3.5 text-end", EDGE, "ps-0")}>
                <span className="block text-body-small font-[600] text-text-primary @min-[560px]:text-body">
                  {title}
                </span>
                {line ? (
                  <span className="block text-body-small font-[400] text-text-tertiary">
                    {line}
                  </span>
                ) : null}
              </th>
            ))}
          </tr>
        </thead>
        <tbody>
          {rows.map((row) => (
            <tr key={row.id} className="border-0 border-t border-solid border-border-default">
              <th
                scope="row"
                className={cn(
                  "py-3.5 text-start text-body-small font-[400] text-text-secondary @min-[560px]:text-body",
                  EDGE,
                )}
              >
                {row.label}
              </th>
              {row.cells.map(({ text, tone }, index) => (
                <td
                  key={columns[index]?.id}
                  className={cn(
                    "truncate py-3.5 text-end text-body-small font-[500] tabular-nums @min-[560px]:text-body",
                    EDGE,
                    "ps-0",
                    tone ? NEWS_TONES[tone] : "text-text-primary",
                  )}
                >
                  {text}
                </td>
              ))}
            </tr>
          ))}
        </tbody>
      </table>
      {note ? (
        <p className="m-0 border-0 border-t border-solid border-border-default px-4 py-4 text-body-small text-text-tertiary @min-[560px]:px-6">
          {note}
        </p>
      ) : null}
    </div>
  );
}
