// Web DataTable (design v4 Jobs table, Figma 327:2679): a table from 900 px, cards under it.
// The markup and the props are ours, so screens never import the vendor (use-data-table.ts).
import { type ReactElement, type ReactNode, useSyncExternalStore } from "react";
import { cn } from "./cn";
import { DataTableCards } from "./DataTableCards";
import { DataTableGrid } from "./DataTableGrid";
import { OlderFooter, PagesFooter, TotalsStrip } from "./DataTableParts";
import type { DataTableProps, DataTableTotals } from "./data-table-types";
import { useDataTable } from "./use-data-table";

// The window, not the card: with a job open beside it the table is narrow but still a table.
const WIDE = "(min-width: 900px)";

function onWideChange(changed: () => void) {
  const query = window.matchMedia(WIDE);
  query.addEventListener("change", changed);
  return () => query.removeEventListener("change", changed);
}

const isWide = () => window.matchMedia(WIDE).matches;

export function DataTable<Row extends object>(props: DataTableProps<Row>) {
  const { label, columns, selection, totals, rowOpen, rowAction, card } = props;
  const { header, empty, className } = props;
  const wide = useSyncExternalStore(onWideChange, isWide);
  const view = useDataTable(props);

  const showEmpty = view.isEmpty && empty !== undefined;
  // `empty` keeps "load older" in the same place: older rows can exist, and the focus stays on it.
  const footer = showEmpty && props.pageLabel ? null : footerOf(props, view.pages);

  const shownTotals = showEmpty ? undefined : totals;

  if (card && !selection && !wide) {
    return (
      <SmallLayout className={className} header={header} totals={shownTotals} footer={footer}>
        {showEmpty ? (
          <Frame className="shrink-0">{empty}</Frame>
        ) : (
          <DataTableCards
            label={label}
            sections={view.sections}
            card={card}
            rowOpen={rowOpen}
            rowAction={rowAction}
          />
        )}
      </SmallLayout>
    );
  }

  return (
    <Frame className={className} header={header}>
      {shownTotals ? <TotalsStrip items={shownTotals.items} /> : null}
      {showEmpty ? (
        empty
      ) : (
        <DataTableGrid
          label={label}
          columns={columns}
          sections={view.sections}
          selection={selection}
          allPicked={view.allPicked}
          somePicked={view.somePicked}
          onPickAll={view.pickAll}
          rowOpen={rowOpen}
          rowAction={rowAction}
        />
      )}
      {footer ? (
        <div
          className={cn(
            "box-border flex shrink-0 items-center justify-between gap-3 border-t border-border-default px-5 font-sans",
            props.pageLabel ? "h-16" : "h-14",
          )}
        >
          {footer}
        </div>
      ) : null}
    </Frame>
  );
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
      {header}
      {totals ? (
        <p className="m-0 text-[13px] leading-5 text-text-tertiary tabular-nums">{totals.short}</p>
      ) : null}
      {children}
      {footer ? (
        <div className="flex min-h-14 shrink-0 items-center justify-between gap-3 ps-3.5">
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
        "m-0 box-border flex flex-col overflow-clip rounded-card border border-border-default bg-bg-surface",
        className,
      )}
    >
      {header ? <div className="border-b border-border-default px-5 py-3">{header}</div> : null}
      {children}
    </div>
  );
}
