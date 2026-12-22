// Web DataTable (design v4 Jobs table, Figma 303:1709): TanStack Table keeps the selection and
// the pages; the markup and the props are ours, so screens never import the vendor.
import {
  createPaginatedRowModel,
  type PaginationState,
  type RowSelectionState,
  rowPaginationFeature,
  rowSelectionFeature,
  tableFeatures,
  type Updater,
  useTable,
} from "@tanstack/react-table";
import { type ReactNode, useMemo, useState } from "react";
import { Button } from "./Button";
import { Checkbox } from "./Checkbox";
import { cn } from "./cn";

export type DataTableColumn<Row extends object> = {
  id: string;
  header: string;
  cell: (row: Row) => ReactNode;
  /** `end` for money and counts (right in left-to-right). */
  align?: "start" | "end";
  /** Width in px. Fixed widths keep columns still when text changes. */
  width?: number;
};

export type DataTableSelection<Row extends object> = {
  /** Names the header box that picks every row on the page. */
  selectAllLabel: string;
  /** Names a row's box ("Select job #1042"). */
  rowLabel: (row: Row) => string;
  /** Picked row ids; leave out to let the table keep them. */
  selected?: string[];
  onSelectedChange?: (ids: string[]) => void;
};

export type DataTableProps<Row extends object> = {
  /** Names the table for screen readers. */
  label: string;
  columns: DataTableColumn<Row>[];
  /** Keep the same array between renders (`useMemo`): a new one rebuilds every row. */
  rows: Row[];
  rowId: (row: Row) => string;
  selection?: DataTableSelection<Row>;
  /** Rows per page (10). With `pageCount`, the size of the API's pages. */
  pageSize?: number;
  /** Pages from the API: `rows` is that page, `page` counts from 1. */
  page?: number;
  pageCount?: number;
  onPageChange?: (page: number) => void;
  /** Footer text, as "Page 1 of 19". */
  pageLabel: (page: number, count: number) => string;
  previousLabel: string;
  nextLabel: string;
  /** Above the table, inside the card (title, count, menu). */
  header?: ReactNode;
  /** Shown instead of the table when there are no rows. */
  empty?: ReactNode;
  className?: string;
};

const features = tableFeatures({
  rowSelectionFeature,
  rowPaginationFeature,
  paginatedRowModel: createPaginatedRowModel(),
});

const NO_COLUMNS: never[] = [];

function apply<T>(updater: Updater<T>, old: T): T {
  return typeof updater === "function" ? (updater as (old: T) => T)(old) : updater;
}

function toState(ids: string[]): RowSelectionState {
  return Object.fromEntries(ids.map((id) => [id, true]));
}

/** Picked ids in row order, then ids from other pages. */
function toIds(state: RowSelectionState, order: string[]): string[] {
  const picked = Object.keys(state).filter((id) => state[id]);
  return [...order.filter((id) => state[id]), ...picked.filter((id) => !order.includes(id))];
}

const cellAlign = (align: DataTableColumn<object>["align"]) =>
  align === "end" ? "text-end" : "text-start";

export function DataTable<Row extends object>({
  label,
  columns,
  rows,
  rowId,
  selection,
  pageSize = 10,
  page,
  pageCount,
  onPageChange,
  pageLabel,
  previousLabel,
  nextLabel,
  header,
  empty,
  className,
}: DataTableProps<Row>) {
  const fromApi = pageCount !== undefined;
  const [ownSelection, setOwnSelection] = useState<RowSelectionState>({});
  const [ownPage, setOwnPage] = useState(0);
  const rowSelection = selection?.selected ? toState(selection.selected) : ownSelection;
  // Only the page index is state, so a new `pageSize` applies on the next render.
  const lastPage = Math.max(0, Math.ceil(rows.length / pageSize) - 1);
  const pagination: PaginationState = fromApi
    ? { pageIndex: (page ?? 1) - 1, pageSize }
    : { pageIndex: Math.min(ownPage, lastPage), pageSize };
  const order = useMemo(() => rows.map(rowId), [rows, rowId]);

  const table = useTable({
    features,
    columns: NO_COLUMNS,
    data: rows,
    getRowId: (row: Row) => rowId(row),
    enableRowSelection: Boolean(selection),
    manualPagination: fromApi,
    ...(fromApi && { pageCount }),
    state: { rowSelection, pagination },
    onRowSelectionChange: (updater) => {
      const next = apply(updater, rowSelection);
      if (!selection?.selected) setOwnSelection(next);
      selection?.onSelectedChange?.(toIds(next, order));
    },
    onPaginationChange: (updater) => {
      const next = apply(updater, pagination);
      if (fromApi) onPageChange?.(next.pageIndex + 1);
      else setOwnPage(next.pageIndex);
    },
  });

  if (rows.length === 0 && empty !== undefined) {
    return <Frame className={className} header={header} body={empty} />;
  }

  const count = table.getPageCount();
  const shown = table.getRowModel().rows;
  const allPicked = table.getIsAllPageRowsSelected();
  const somePicked = table.getIsSomePageRowsSelected();

  return (
    <Frame
      className={className}
      header={header}
      body={
        <>
          <div className="min-h-0 flex-1 overflow-auto">
            <table aria-label={label} className="m-0 w-full border-collapse font-sans">
              <thead className="sticky top-0 z-10">
                <tr className="h-11 border-b border-border-default bg-bg-page">
                  {selection ? (
                    <th scope="col" className="w-6 ps-4 pe-0 text-start">
                      <Checkbox
                        label={selection.selectAllLabel}
                        hideLabel
                        checked={allPicked}
                        indeterminate={somePicked && !allPicked}
                        onCheckedChange={(on) => table.toggleAllPageRowsSelected(on)}
                      />
                    </th>
                  ) : null}
                  {columns.map((column) => (
                    <th
                      key={column.id}
                      scope="col"
                      style={column.width ? { width: column.width } : undefined}
                      className={cn(
                        "px-4 text-caption text-text-tertiary whitespace-nowrap",
                        cellAlign(column.align),
                      )}
                    >
                      {column.header}
                    </th>
                  ))}
                </tr>
              </thead>
              <tbody>
                {shown.map((row) => {
                  const picked = row.getIsSelected();
                  return (
                    <tr
                      key={row.id}
                      aria-selected={selection ? picked : undefined}
                      className={cn(
                        "h-16 border-b border-border-default last:border-b-0",
                        "text-body-small text-text-primary hover:bg-bg-hover",
                        picked && "bg-bg-selected hover:bg-bg-selected",
                      )}
                    >
                      {selection ? (
                        <td className="w-6 ps-4 pe-0">
                          <Checkbox
                            label={selection.rowLabel(row.original)}
                            hideLabel
                            checked={picked}
                            onCheckedChange={(on) => row.toggleSelected(on)}
                          />
                        </td>
                      ) : null}
                      {columns.map((column) => (
                        <td key={column.id} className={cn("px-4", cellAlign(column.align))}>
                          {column.cell(row.original)}
                        </td>
                      ))}
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
          {count > 1 ? (
            <div className="flex h-16 items-center justify-between border-t border-border-default px-4 font-sans">
              <span className="text-body-small text-text-primary">
                {pageLabel(pagination.pageIndex + 1, count)}
              </span>
              <div className="flex gap-2">
                <Button
                  variant="secondary"
                  size="sm"
                  disabled={!table.getCanPreviousPage()}
                  onClick={() => table.previousPage()}
                >
                  {previousLabel}
                </Button>
                <Button
                  variant="secondary"
                  size="sm"
                  disabled={!table.getCanNextPage()}
                  onClick={() => table.nextPage()}
                >
                  {nextLabel}
                </Button>
              </div>
            </div>
          ) : null}
        </>
      }
    />
  );
}

/**
 * The white card: clip keeps the round corners. The table scrolls in its own box: sideways when
 * the window is narrow, and down when the caller caps the card's height (the header sticks there).
 */
function Frame({
  header,
  body,
  className,
}: {
  header?: ReactNode;
  body: ReactNode;
  className?: string | undefined;
}) {
  return (
    <div
      className={cn(
        "m-0 box-border flex flex-col overflow-clip rounded-card border border-border-default bg-bg-surface",
        className,
      )}
    >
      {header ? <div className="border-b border-border-default px-4 py-3">{header}</div> : null}
      {body}
    </div>
  );
}
