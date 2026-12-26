// What the web DataTable shows: TanStack Table keeps the selection and the pages, we cut its rows
// into groups. Only this file imports the vendor.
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
import { useMemo, useState } from "react";
import type { DataTableGroup, DataTableProps, DataTableSection } from "./data-table-types";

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

export function useDataTable<Row extends object>({
  rows,
  groups,
  rowId,
  selection,
  pageSize = 10,
  page,
  pageCount,
  onPageChange,
  pageLabel,
}: DataTableProps<Row>) {
  const fromApi = pageCount !== undefined;
  const [ownSelection, setOwnSelection] = useState<RowSelectionState>({});
  const [ownPage, setOwnPage] = useState(0);
  const rowSelection = selection?.selected ? toState(selection.selected) : ownSelection;
  const data = useMemo(
    () => (groups ? groups.flatMap((group) => group.rows) : rows),
    [groups, rows],
  );
  // Without page props every row is on the one page.
  const size = pageLabel ? pageSize : Math.max(1, data.length);
  // Only the page index is state, so a new `pageSize` applies on the next render.
  const lastPage = Math.max(0, Math.ceil(data.length / size) - 1);
  const pagination: PaginationState = {
    pageIndex: fromApi ? (page ?? 1) - 1 : Math.min(ownPage, lastPage),
    pageSize: size,
  };
  const order = useMemo(() => data.map(rowId), [data, rowId]);

  const table = useTable({
    features,
    columns: NO_COLUMNS,
    data,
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

  const shown = table.getRowModel().rows.map((row) => ({
    id: row.id,
    row: row.original,
    picked: row.getIsSelected(),
    toggle: (on: boolean) => row.toggleSelected(on),
  }));

  return {
    isEmpty: data.length === 0,
    sections: groups ? toSections(groups, shown) : [{ id: "rows", rows: shown }],
    allPicked: table.getIsAllPageRowsSelected(),
    somePicked: table.getIsSomePageRowsSelected(),
    pickAll: (on: boolean) => table.toggleAllPageRowsSelected(on),
    pages: {
      current: pagination.pageIndex + 1,
      // The API's count can shrink under the page shown: never "Page 3 of 2".
      count: Math.max(table.getPageCount(), pagination.pageIndex + 1),
      onPrevious: table.getCanPreviousPage() ? () => table.previousPage() : undefined,
      onNext: table.getCanNextPage() ? () => table.nextPage() : undefined,
    },
  };
}

/** Cuts the drawn rows back into their groups; a group with no rows and no button is left out. */
function toSections<Row extends object>(
  groups: DataTableGroup<Row>[],
  shown: DataTableSection<Row>["rows"],
): DataTableSection<Row>[] {
  let start = 0;
  return groups
    .map(({ rows, ...group }) => {
      const from = start;
      start += rows.length;
      return { ...group, rows: shown.slice(from, start) };
    })
    .filter((section) => section.rows.length > 0 || section.action);
}
