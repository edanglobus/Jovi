// Web DataTable (design v4 Jobs table, Figma 327:2679): a table from 900 px, cards under it.
// The markup and the props are ours, so screens never import the vendor (use-data-table.ts).
import type { ReactElement, ReactNode } from "react";
import { cn } from "./cn";
import { DataTableCards } from "./DataTableCards";
import { type DataTableEmptyProps, EmptyCard } from "./DataTableEmpty";
import { DataTableGrid } from "./DataTableGrid";
import { OlderFooter, PagesFooter, TotalsStrip } from "./DataTableParts";
import type { DataTableProps, DataTableTotals } from "./data-table-types";
import { FLAT_PAGE } from "./layer";
import { useDataTable } from "./use-data-table";
import { useMedia } from "./use-media";

// The window, not the card: with a job open beside it the table is narrow but still a table.
const WIDE = "(min-width: 900px)";

export function DataTable<Row extends object>(props: DataTableProps<Row>) {
  const { label, columns, selection, totals, rowOpen, rowAction, card } = props;
  const { header, className } = props;
  const wide = useMedia(WIDE);
  const view = useDataTable(props);

  const { none, after } = emptyPartsOf(props, view.isEmpty);
  const start = none ?? after;
  const sections = none ? [] : view.sections;
  // `empty` keeps "load older" in the same place: older rows can exist, and the focus stays on it.
  // An empty later page keeps its pages too: Previous is the way back.
  const isEmptyFirstPage = none && props.pageLabel && view.pages.current === 1;
  const footer = isEmptyFirstPage ? null : footerOf(props, view.pages);

  const shownTotals = none ? undefined : totals;

  if (card && !selection && !wide) {
    return (
      <SmallLayout className={className} header={header} totals={shownTotals} footer={footer}>
        <DataTableCards
          label={label}
          sections={sections}
          card={card}
          rowOpen={rowOpen}
          rowAction={rowAction}
        />
        {start ? (
          <Frame className="shrink-0">
            <EmptyCard {...start} />
          </Frame>
        ) : null}
      </SmallLayout>
    );
  }

  return (
    <Frame className={className} header={header}>
      {shownTotals ? <TotalsStrip items={shownTotals.items} /> : null}
      <DataTableGrid
        label={label}
        columns={columns}
        sections={sections}
        // Nothing to pick, so no box to pick every row.
        selection={none ? undefined : selection}
        allPicked={view.allPicked}
        somePicked={view.somePicked}
        onPickAll={view.pickAll}
        rowOpen={rowOpen}
        rowAction={rowAction}
        empty={start}
      />
      {footer ? (
        <div
          className={cn(
            "box-border flex shrink-0 items-center justify-between gap-3 border-t border-border-default px-5 font-sans flat:px-2",
            props.pageLabel ? "h-16" : "h-14",
          )}
        >
          {footer}
        </div>
      ) : null}
    </Frame>
  );
}

/** `none`: in place of the rows. `after`: under the few that are there. */
function emptyPartsOf<Row extends object>(
  { empty, next, outline, emptyPicture }: DataTableProps<Row>,
  isEmpty: boolean,
): { none?: DataTableEmptyProps; after?: DataTableEmptyProps } {
  if (isEmpty && empty !== undefined) return { none: { empty, outline, picture: emptyPicture } };
  return next ? { after: { empty: next, outline, outlines: 2 } } : {};
}

/** Under 900 px: no card around it all, each group (or `empty`) has its own. */
function SmallLayout({
  className,
  header,
  totals,
  footer,
  children,
}: {
  className?: string | undefined;
  header?: ReactNode;
  totals?: DataTableTotals | undefined;
  footer: ReactElement | null;
  children: ReactNode;
}) {
  return (
    <div className={cn("m-0 flex flex-col gap-3 overflow-y-auto font-sans", className)}>
      {header || totals ? (
        <div className="flex flex-col gap-3 pictured:rounded-card pictured:bg-bg-card pictured:px-4 pictured:py-3">
          {header}
          {totals ? (
            <p className="m-0 text-[13px] leading-5 text-text-tertiary tabular-nums">
              {totals.short}
            </p>
          ) : null}
        </div>
      ) : null}
      {children}
      {footer ? (
        <div className="flex min-h-14 shrink-0 items-center justify-between gap-3 ps-3.5 pictured:rounded-card pictured:bg-bg-card">
          {footer}
        </div>
      ) : null}
    </div>
  );
}

/** Previous and Next, or the note and "load older"; null when there is nothing to show. */
function footerOf<Row extends object>(
  props: DataTableProps<Row>,
  { current, count, onPrevious, onNext }: ReturnType<typeof useDataTable>["pages"],
): ReactElement | null {
  if (props.pageLabel) {
    if (count <= 1) return null;
    return (
      <PagesFooter
        label={props.pageLabel(current, count)}
        previousLabel={props.previousLabel}
        nextLabel={props.nextLabel}
        onPrevious={onPrevious}
        onNext={onNext}
      />
    );
  }
  const { footerNote, loadMore } = props;
  return footerNote || loadMore ? <OlderFooter note={footerNote} loadMore={loadMore} /> : null;
}

/**
 * The white card: clip keeps the round corners. The table scrolls in its own box: sideways when
 * the window is narrow, and down when the caller caps the card's height (the header sticks there).
 */
function Frame({
  header,
  children,
  className,
}: {
  header?: ReactNode;
  children: ReactNode;
  className?: string | undefined;
}) {
  return (
    <div
      className={cn(
        "m-0 box-border flex flex-col overflow-clip rounded-card border border-border-default bg-bg-card",
        FLAT_PAGE,
        "flat:rounded-none flat:border-0",
        className,
      )}
    >
      {header ? (
        <div className="border-b border-border-default px-5 py-3 flat:px-2">{header}</div>
      ) : null}
      {children}
    </div>
  );
}
