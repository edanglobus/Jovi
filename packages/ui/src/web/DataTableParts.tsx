// Pieces the web DataTable shows the same way in the table and in the cards under 900 px.
import type { MouseEvent } from "react";
import { Button } from "./Button";
import { ButtonLink } from "./ButtonLink";
import { cn } from "./cn";
import type {
  DataTableAction,
  DataTableLoadMore,
  DataTableRowOpen,
  DataTableSection,
  DataTableTotals,
} from "./data-table-types";
import { STEP_WORDS } from "./step-classes";

/** Busy, but still in the Tab order: `disabled` would drop the focus. */
const BUSY = "aria-disabled:cursor-default aria-disabled:opacity-45";

const CONTROLS = "a, button, input, select, textarea, label, [role=button], [role=checkbox]";

/** A row that opens. A disabled Button lets the mouse through, so its click would open the row. */
export const OPENS = "cursor-pointer [&_:disabled]:pointer-events-auto!";

const OPEN_BUTTON = "data-row-open";

/** How this row opens; undefined when it can't. */
export const opening = <Row extends object>(
  rowOpen: DataTableRowOpen<Row> | undefined,
  row: Row,
): DataTableRowOpen<Row> | undefined => (rowOpen?.canOpen?.(row) === false ? undefined : rowOpen);

/** Opens the row on a click, unless the click was on a control or in a menu opened from the row. */
export function openOnClick<Row extends object>(
  rowOpen: DataTableRowOpen<Row> | undefined,
  row: Row,
) {
  if (!rowOpen) return undefined;
  return (event: MouseEvent<HTMLElement>) => {
    const target = event.target as Element;
    // React sends clicks in a portal (a menu) here too, though it is not inside the row.
    if (!event.currentTarget.contains(target) || target.closest(CONTROLS)) return;
    // The focus comes back here when what opened is closed (a drawer returns it where it was).
    event.currentTarget
      .querySelector<HTMLElement>(`[${OPEN_BUTTON}]`)
      ?.focus({ preventScroll: true });
    rowOpen.onOpen(row);
  };
}

/** The row's keyboard way in: covers the row, seen only as its focus ring. The mouse goes through. */
export function OpenButton<Row extends object>({
  rowOpen,
  row,
  isOpen,
}: {
  rowOpen: DataTableRowOpen<Row>;
  row: Row;
  isOpen: boolean;
}) {
  return (
    <button
      type="button"
      {...{ [OPEN_BUTTON]: "" }}
      aria-label={rowOpen.label(row)}
      aria-current={isOpen ? "true" : undefined}
      onClick={() => rowOpen.onOpen(row)}
      className="pointer-events-none absolute inset-0 m-0 box-border border-0 bg-transparent p-0 outline-none focus-visible:ring-4 focus-visible:ring-inset focus-visible:ring-focus-ring"
    />
  );
}

export function ActionButton({
  action,
  isSoft = false,
}: {
  action: DataTableAction;
  isSoft?: boolean;
}) {
  const variant = (action.isSoft ?? isSoft) ? "soft" : "secondary";
  if (action.href !== undefined) {
    return (
      <ButtonLink href={action.href} variant={variant} size="sm" aria-label={action.name}>
        {action.label}
      </ButtonLink>
    );
  }
  return (
    <Button
      variant={variant}
      size="sm"
      aria-label={action.name}
      aria-disabled={action.busy || undefined}
      onClick={() => {
        if (!action.busy) action.onSelect();
      }}
      className={BUSY}
    >
      {action.label}
    </Button>
  );
}

/** A group's title, note, total and button. The caller gives the 48 px band around it. */
export function BandText<Row extends object>({
  section: { title, titleStep, note, total, action },
}: {
  section: DataTableSection<Row>;
}) {
  const end = "text-[13px] font-[500] leading-5 text-text-secondary tabular-nums";
  const name = (
    <span
      className={cn(
        "text-body font-[600] flat:text-label flat:phone:text-title",
        titleStep ? STEP_WORDS[titleStep] : "text-text-primary",
      )}
    >
      {title}
    </span>
  );
  return (
    <span className="flex items-center justify-between gap-3 flat:phone:px-1">
      {note ? (
        // With no room the note goes under the title.
        <span className="flex min-w-0 flex-1 flex-wrap items-baseline gap-x-2.5 wrap-anywhere">
          {name}
          <span className={end}>{note}</span>
        </span>
      ) : (
        <span className="min-w-0 flex-1">{name}</span>
      )}
      {total ? <span className={end}>{total}</span> : null}
      {action ? (
        <span className="shrink-0 font-[400]">
          <ActionButton action={action} />
        </span>
      ) : null}
    </span>
  );
}

const TOTAL_TONES = { success: "text-money-positive", warning: "text-status-warning" };

export function TotalsStrip({ items }: { items: DataTableTotals["items"] }) {
  return (
    <dl className="m-0 flex flex-wrap gap-x-6 gap-y-3 border-b border-border-default px-5 py-3 font-sans flat:px-2">
      {items.map(({ label, value, tone }) => (
        <div key={label} className="flex flex-col">
          <dt className="text-caption font-[400] text-text-tertiary">{label}</dt>
          <dd
            className={`m-0 text-body font-[600] tabular-nums ${tone ? TOTAL_TONES[tone] : "text-text-primary"}`}
          >
            {value}
          </dd>
        </div>
      ))}
    </dl>
  );
}

/** Row count and "Show older jobs". */
export function OlderFooter({
  note,
  loadMore,
}: {
  note?: string | undefined;
  loadMore?: DataTableLoadMore | undefined;
}) {
  return (
    <>
      <span className="text-[13px] leading-5 text-text-tertiary tabular-nums">{note}</span>
      {loadMore ? (
        <Button
          variant="tertiary"
          size="sm"
          aria-disabled={loadMore.loading || undefined}
          aria-busy={loadMore.loading || undefined}
          onClick={() => {
            if (!loadMore.loading) loadMore.onLoad();
          }}
          className={BUSY}
        >
          {loadMore.label}
        </Button>
      ) : null}
    </>
  );
}

export function PagesFooter({
  label,
  previousLabel,
  nextLabel,
  onPrevious,
  onNext,
}: {
  label: string;
  previousLabel: string;
  nextLabel: string;
  /** Left out on the first page. */
  onPrevious?: (() => void) | undefined;
  /** Left out on the last page. */
  onNext?: (() => void) | undefined;
}) {
  return (
    <>
      <span className="text-body-small text-text-primary">{label}</span>
      <div className="flex gap-2">
        <Button variant="secondary" size="sm" disabled={!onPrevious} onClick={onPrevious}>
          {previousLabel}
        </Button>
        <Button variant="secondary" size="sm" disabled={!onNext} onClick={onNext}>
          {nextLabel}
        </Button>
      </div>
    </>
  );
}
