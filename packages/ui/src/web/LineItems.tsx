// Web LineItems (design v0-release web-estimate): priced lines in a card, then the totals. A cell is
// text or an Input. In a narrow card a line is a block: the item, then quantity, price and total.
import type { ReactNode } from "react";
import { cn } from "./cn";
import { Icon } from "./Icon";
import { FLAT, ICON_BUTTON, LINE_SHADOW } from "./layer";
import { Tooltip } from "./Tooltip";

export type LineItem = {
  id: string;
  item: ReactNode;
  quantity: ReactNode;
  price: ReactNode;
  total: string;
  /** The X at the end of the line; `label` names the item it removes. */
  remove?: { label: string; onRemove: () => void };
};

export type LineItemsProps = {
  /** Names the card for screen readers. */
  label: string;
  /** Column labels; in a narrow card each one sits over its cell. */
  labels: { item: string; quantity: string; price: string; total: string };
  rows: readonly LineItem[];
  /** Under the lines: the Add item button. */
  add?: ReactNode;
  /** In the order shown; `strong` is the total to pay. */
  totals: readonly { label: string; value: string; strong?: boolean }[];
  /** A calm line under the totals. */
  note?: string;
  /** On a card of the page's own (an invoice): no box around it. */
  plain?: boolean;
};

const BOX = "overflow-clip rounded-sheet border border-solid border-border-default bg-bg-card";
const BOX_PADDING = "px-4 @min-[560px]:px-5";
const WIDE = "@min-[560px]:grid-cols-[minmax(0,1fr)_72px_112px_104px]";
const WIDE_WITH_REMOVE = "@min-[560px]:grid-cols-[minmax(0,1fr)_72px_112px_96px_32px]";
const HEAD = "text-caption text-text-tertiary";
const TEXT = "flex items-center text-body-small tabular-nums @min-[560px]:min-h-10";

export function LineItems({ label, labels, rows, add, totals, note, plain }: LineItemsProps) {
  const padding = plain ? "px-0" : BOX_PADDING;
  const isForm = rows.some((row) => row.remove);
  const wide = isForm ? WIDE_WITH_REMOVE : WIDE;
  // The totals line up with the lines' totals, not with the X.
  const totalsEnd = isForm && "@min-[560px]:pe-16";
  // Beside fields, text is as tall as they are.
  const text = cn(TEXT, isForm && "min-h-10");
  return (
    <section
      aria-label={label}
      className={cn(
        "@container m-0 box-border font-sans text-text-primary",
        !plain && [BOX, LINE_SHADOW, FLAT],
      )}
    >
      {/* Every cell says its own label to a screen reader. */}
      <div
        aria-hidden="true"
        className={cn(
          "hidden gap-x-3 py-3 @min-[560px]:grid",
          !plain && "bg-bg-page flat:bg-transparent",
          padding,
          wide,
          HEAD,
          "[&>*:nth-child(n+2)]:text-end",
        )}
      >
        <span>{labels.item}</span>
        <span>{labels.quantity}</span>
        <span>{labels.price}</span>
        <span>{labels.total}</span>
      </div>
      <ul className="m-0 list-none p-0">
        {rows.map((row) => (
          <li
            key={row.id}
            className={cn(
              "m-0 box-border grid grid-cols-[72px_minmax(0,1fr)_minmax(0,1fr)] items-start gap-x-3 gap-y-2 border-0 border-t border-solid border-border-default py-3 first:border-t-0 @min-[560px]:py-2.5 @min-[560px]:first:border-t",
              padding,
              wide,
            )}
          >
            <div className="col-span-3 flex min-w-0 items-start gap-2 @min-[560px]:contents">
              <Cell
                text={text}
                label={labels.item}
                hideLabel={!isForm}
                className="flex-1 wrap-anywhere"
              >
                {row.item}
              </Cell>
              {row.remove ? (
                <div className="mt-[18px] flex h-10 items-center @min-[560px]:order-last @min-[560px]:mt-0">
                  <Tooltip words={row.remove.label}>
                    <button
                      type="button"
                      aria-label={row.remove.label}
                      onClick={row.remove.onRemove}
                      className={ICON_BUTTON}
                    >
                      <Icon name="x" size={18} />
                    </button>
                  </Tooltip>
                </div>
              ) : null}
            </div>
            <Cell text={text} label={labels.quantity} end>
              {row.quantity}
            </Cell>
            <Cell text={text} label={labels.price} end>
              {row.price}
            </Cell>
            <Cell text={text} label={labels.total} end strong>
              {row.total}
            </Cell>
          </li>
        ))}
      </ul>
      {add ? (
        <div
          className={cn(
            "border-0 border-t border-solid border-border-default py-1.5",
            "px-1 @min-[560px]:px-2",
          )}
        >
          {add}
        </div>
      ) : null}
      <dl
        className={cn(
          "m-0 flex flex-col gap-2 border-0 border-t border-solid border-border-default py-4",
          padding,
          totalsEnd,
        )}
      >
        {totals.map((total) => (
          <div
            key={total.label}
            className="flex items-baseline justify-between gap-6 @min-[560px]:justify-end"
          >
            <dt
              className={cn(
                "text-body-small",
                total.strong ? "text-body font-[600]" : "text-text-secondary",
              )}
            >
              {total.label}
            </dt>
            <dd
              className={cn(
                "m-0 min-w-32 text-end tabular-nums",
                total.strong ? "text-title" : "text-body-small font-[500]",
              )}
            >
              {total.value}
            </dd>
          </div>
        ))}
      </dl>
      {note ? (
        <p
          className={cn(
            "m-0 pb-4 text-body-small text-text-tertiary @min-[560px]:text-end",
            padding,
            totalsEnd,
          )}
        >
          {note}
        </p>
      ) : null}
    </section>
  );
}

/** A label over the cell in a narrow card, only read aloud in a wide one. */
function Cell({
  label,
  text,
  hideLabel,
  end,
  strong,
  className,
  children,
}: {
  label: string;
  /** The look of plain text. */
  text: string;
  /** For screen readers only, in a narrow card too. */
  hideLabel?: boolean;
  end?: boolean;
  strong?: boolean;
  className?: string;
  children: ReactNode;
}) {
  return (
    <div className={cn("flex min-w-0 flex-col", className)}>
      <span className={cn(HEAD, end && "text-end", hideLabel ? "sr-only" : "@min-[560px]:sr-only")}>
        {label}
      </span>
      {typeof children === "string" ? (
        <span className={cn(text, end && "justify-end", strong && "font-[600]")}>{children}</span>
      ) : (
        children
      )}
    </div>
  );
}
