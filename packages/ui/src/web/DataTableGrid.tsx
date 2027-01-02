// The <table> of the web DataTable (design/v4/jobs-table.png): labels, group bands, rows.
import { Checkbox } from "./Checkbox";
import { cn } from "./cn";
import { type DataTableEmptyProps, EmptyPicture, EmptyTableBody } from "./DataTableEmpty";
import { ActionButton, BandText, OPENS, OpenButton, opening, openOnClick } from "./DataTableParts";
import type {
  DataTableColumn,
  DataTableRowAction,
  DataTableRowOpen,
  DataTableSection,
  DataTableSelection,
} from "./data-table-types";

/** A row is open beside the table (a Drawer from 1200 px): what does not fit goes, no side scroll. */
const BESIDE_NEEDS = {
  medium: "min-[1200px]:@max-[560px]:hidden",
  wide: "min-[1200px]:@max-[860px]:hidden",
};

/** Opacity, so its room stays and the keyboard finds it. */
const ON_HOVER =
  "opacity-0 transition-opacity duration-100 focus-within:opacity-100 group-hover/row:opacity-100 group-focus-within/row:opacity-100 [@media(hover:none)]:opacity-100";

export type DataTableGridProps<Row extends object> = {
  label: string;
  columns: DataTableColumn<Row>[];
  sections: DataTableSection<Row>[];
  selection?: DataTableSelection<Row> | undefined;
  allPicked: boolean;
  somePicked: boolean;
  onPickAll: (on: boolean) => void;
  rowOpen?: DataTableRowOpen<Row> | undefined;
  rowAction?: DataTableRowAction<Row> | undefined;
  /** Its row and outlines go after the rows, or in their place when `sections` has none. */
  empty?: DataTableEmptyProps | undefined;
};

/** Cells sit 16 px apart and 20 px from the card's edge. */
const CELL = "px-4 first:ps-5 last:pe-5 flat:first:ps-2 flat:last:pe-2";
const CHECK_CELL = "w-6 ps-5 pe-0 flat:ps-2";

// A shadow, not a border: a collapsed border scrolls away from under a sticky header.
const HEAD_CELL =
  "text-[11px] font-[500] uppercase leading-4 tracking-[0.05em] whitespace-nowrap text-text-tertiary look:text-caption look:tracking-normal look:normal-case shadow-[inset_0_-1px_0_var(--color-border-default)]";

const SORTED = { down: "descending", up: "ascending" } as const;

/** Its padding goes out of the cell, so its words line up with the rows. */
function SortHead({
  name,
  by,
  onSort,
}: { name: string } & NonNullable<DataTableColumn<object>["sort"]>) {
  return (
    <button
      type="button"
      onClick={onSort}
      className={cn(
        "-mx-1.5 my-0 inline-flex min-h-8 cursor-pointer items-center gap-1 rounded-control border-0 bg-transparent px-1.5 [font:inherit] text-inherit [letter-spacing:inherit] outline-none hover:text-text-primary focus-visible:ring-4 focus-visible:ring-focus-ring",
        by && "font-[600] text-text-link",
      )}
    >
      {name}
      {by ? <span aria-hidden="true">{by === "down" ? "↓" : "↑"}</span> : null}
    </button>
  );
}

const cellAlign = (align: DataTableColumn<object>["align"]) =>
  align === "end" ? "text-end" : "text-start";

const isOpenBeside = <Row extends object>(rowOpen: DataTableRowOpen<Row> | undefined) =>
  rowOpen?.beside === true && rowOpen.openId !== undefined;

const fits = (isBeside: boolean, { besideNeeds }: Pick<DataTableColumn<object>, "besideNeeds">) =>
  isBeside && besideNeeds ? BESIDE_NEEDS[besideNeeds] : undefined;

export function DataTableGrid<Row extends object>({
  label,
  columns,
  sections,
  selection,
  allPicked,
  somePicked,
  onPickAll,
  rowOpen,
  rowAction,
  empty,
}: DataTableGridProps<Row>) {
  const isBeside = isOpenBeside(rowOpen);
  const columnCount = columns.length + (selection ? 1 : 0) + (rowAction ? 1 : 0);

  return (
    // scroll-pt-10: Shift+Tab stops below the 40 px sticky labels, not under them.
    // The new look in a wide window: the page scrolls, and the labels stay under its top (B952).
    // isolate: the labels' z-10 stays in the table, never over a drawer on the page.
    <div className="@container isolate min-h-0 flex-1 scroll-pt-10 overflow-auto min-[1200px]:wide:overflow-visible">
      <table aria-label={label} className="m-0 w-full border-collapse font-sans">
        <thead className="sticky top-0 z-10 min-[1200px]:wide:top-(--page-top)">
          <tr className="h-10 bg-bg-surface flat:wide:bg-(--page-fill,var(--color-bg-page))">
            {selection ? (
              <th scope="col" className={cn(HEAD_CELL, CHECK_CELL, "text-start")}>
                <Checkbox
                  label={selection.selectAllLabel}
                  hideLabel
                  checked={allPicked}
                  indeterminate={somePicked && !allPicked}
                  onCheckedChange={onPickAll}
                />
              </th>
            ) : null}
            {columns.map((column) => (
              <th
                key={column.id}
                scope="col"
                style={column.width ? { width: column.width } : undefined}
                aria-sort={column.sort?.by ? SORTED[column.sort.by] : undefined}
                className={cn(HEAD_CELL, CELL, cellAlign(column.align), fits(isBeside, column))}
              >
                {column.sort ? <SortHead {...column.sort} name={column.header} /> : column.header}
              </th>
            ))}
            {rowAction ? (
              <th
                scope="col"
                className={cn(
                  HEAD_CELL,
                  CELL,
                  rowAction.isOnHover && "w-px",
                  isBeside && BESIDE_NEEDS.wide,
                )}
              >
                <span className="sr-only">{rowAction.columnLabel}</span>
              </th>
            ) : null}
          </tr>
        </thead>
        {sections.map((section) => (
          <tbody key={section.id}>
            {section.title === undefined ? null : (
              <tr className="h-12 border-b border-border-default bg-bg-selected flat:bg-transparent">
                <th scope="rowgroup" colSpan={columnCount} className="px-5 text-start flat:px-2">
                  <BandText section={section} />
                </th>
              </tr>
            )}
            {section.rows.map((item) => (
              <GridRow
                key={item.id}
                item={item}
                columns={columns}
                selection={selection}
                rowOpen={rowOpen}
                rowAction={rowAction}
              />
            ))}
            {section.more ? (
              <tr className="h-12 border-b border-border-default in-[tbody:last-child]:last:border-b-0">
                <td colSpan={columnCount} className="px-5 text-center">
                  {section.more}
                </td>
              </tr>
            ) : null}
          </tbody>
        ))}
        {empty ? (
          <EmptyTableBody
            empty={empty.empty}
            outline={empty.outline}
            outlines={empty.outlines}
            columns={columns}
            columnCount={columnCount}
            cell={(column) => cn(CELL, fits(isBeside, column))}
          />
        ) : null}
      </table>
      {empty?.picture ? <EmptyPicture {...empty.picture} onOutline={empty.outline} /> : null}
    </div>
  );
}

function GridRow<Row extends object>({
  item: { id, row, picked, toggle },
  columns,
  selection,
  rowOpen,
  rowAction,
}: Pick<DataTableGridProps<Row>, "columns" | "selection" | "rowOpen" | "rowAction"> & {
  item: DataTableSection<Row>["rows"][number];
}) {
  const isBeside = isOpenBeside(rowOpen);
  const isOpen = rowOpen?.openId === id;
  const action = rowAction?.forRow(row);
  const opens = opening(rowOpen, row);
  const openButton = opens ? <OpenButton rowOpen={opens} row={row} isOpen={isOpen} /> : null;
  return (
    // The row's open button is the keyboard way in.
    <tr
      aria-selected={selection ? picked : undefined}
      onClick={openOnClick(opens, row)}
      className={cn(
        "group/row h-14 border-b border-border-default in-[tbody:last-child]:last:border-b-0",
        "text-body-small text-text-primary",
        picked || isOpen ? "bg-bg-brand-subtle hover:bg-bg-brand-subtle" : "hover:bg-bg-hover",
        opens && `relative ${OPENS}`,
      )}
    >
      {selection ? (
        <td className={CHECK_CELL}>
          {openButton}
          <Checkbox
            label={selection.rowLabel(row)}
            hideLabel
            checked={picked}
            onCheckedChange={toggle}
          />
        </td>
      ) : null}
      {columns.map((column, i) => (
        <td
          key={column.id}
          // Without a limit a long one-line text would widen its column instead of being cut.
          style={{ maxWidth: column.minWidth ?? column.width }}
          className={cn(
            CELL,
            cellAlign(column.align),
            fits(isBeside, column),
            // The first column gives its room first.
            i === 0 && isBeside && "min-[1200px]:@max-[860px]:max-w-[120px]!",
          )}
        >
          {i === 0 && !selection ? openButton : null}
          {column.cell(row)}
        </td>
      ))}
      {rowAction ? (
        <td className={cn(CELL, "text-end", isBeside && BESIDE_NEEDS.wide)}>
          {action ? (
            <span className={rowAction.isOnHover ? ON_HOVER : undefined}>
              <ActionButton action={action} isSoft={rowAction.isOnHover === true} />
            </span>
          ) : null}
        </td>
      ) : null}
    </tr>
  );
}
