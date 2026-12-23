// The web DataTable with no rows (design/v4/empty-states): it keeps its frame. `empty` is the first
// row, outline rows show the shape of what comes, and a picture may sit on the last faded ones.
import type { ReactNode } from "react";
import { cn } from "./cn";
import type { DataTableColumn, DataTablePicture } from "./data-table-types";
import { OUTLINE_FADE, OutlineCell, OutlineRows } from "./OutlineRows";

export type DataTableEmptyProps = {
  empty: ReactNode;
  outline?: boolean | undefined;
  picture?: DataTablePicture | undefined;
  /** How many outline rows: fewer under rows that are there. */
  outlines?: number | undefined;
};

/** The table's body: under the same column heads as with rows. */
export function EmptyTableBody<Row extends object>({
  empty,
  outline,
  outlines = OUTLINE_FADE.length,
  columns,
  columnCount,
  cell,
}: Omit<DataTableEmptyProps, "picture"> & {
  columns: DataTableColumn<Row>[];
  /** With the row button's column. */
  columnCount: number;
  /** A cell's classes, the same as with rows. */
  cell: (column: DataTableColumn<Row>) => string;
}) {
  return (
    <tbody>
      <tr>
        <td colSpan={columnCount} className="p-0">
          {empty}
        </td>
      </tr>
      {outline
        ? OUTLINE_FADE.slice(-outlines).map((opacity, i) => (
            // biome-ignore lint/a11y/noAriaHiddenOnFocusable: a plain row, nothing in it takes the focus
            <tr
              key={opacity}
              aria-hidden="true"
              style={{ opacity }}
              className="h-16 border-t border-border-default"
            >
              {columns.map((column) => (
                <td key={column.id} className={cell(column)}>
                  <OutlineCell shape={column.outline} index={i} atEnd={column.align === "end"} />
                </td>
              ))}
              {columnCount > columns.length ? <td /> : null}
            </tr>
          ))
        : null}
    </tbody>
  );
}

/** Under 900 px: the same in one card, without heads. */
export function EmptyCard({
  empty,
  outline,
  picture,
  outlines = OUTLINE_FADE.length,
}: DataTableEmptyProps) {
  return (
    <>
      {empty}
      {outline ? <OutlineRows rows={outlines} /> : null}
      {picture ? <EmptyPicture {...picture} onOutline={outline} /> : null}
    </>
  );
}

/** Over the last rows, which have faded out, so the card does not get long. */
export function EmptyPicture({
  picture,
  words,
  onOutline,
}: DataTablePicture & { onOutline?: boolean | undefined }) {
  return (
    <div
      className={cn(
        "relative flex shrink-0 flex-col items-center px-6 pb-9 text-center font-sans [&>img]:-mb-4 [&>img]:h-auto [&>img]:max-w-full",
        onOutline ? "-mt-32" : "pt-6",
      )}
    >
      {picture}
      <h2 className="relative m-0 text-title text-text-primary">{words}</h2>
    </div>
  );
}
