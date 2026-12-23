// Web GroupCard (design v4 web-today): a title on a gray band, then ListRows with a line between.
import { Children, type ReactElement, type ReactNode, useId } from "react";
import { cn } from "./cn";
import { LINE_SHADOW } from "./layer";

export type GroupCardProps = {
  title: string;
  /** Under the title, on the band. */
  line?: string | null;
  /** At the end of the band (a tertiary ButtonLink). */
  action?: ReactElement;
  /** ListRows. */
  children?: ReactNode;
  /** A calm line under the rows, or in their place when there are none. */
  note?: string;
  /** In place of the rows when there are none: an `EmptyRow`, with `OutlineRows` or `HourLines`. */
  empty?: ReactNode;
};

export function GroupCard({ title, line, action, children, note, empty }: GroupCardProps) {
  const titleId = useId();
  const hasRows = Children.toArray(children).length > 0;
  const heading = (
    <h2 id={titleId} className="m-0 text-body font-[600] text-text-primary">
      {title}
    </h2>
  );
  return (
    <section
      aria-labelledby={titleId}
      className={cn(
        "@container m-0 box-border overflow-clip rounded-sheet border border-border-default bg-bg-surface font-sans",
        LINE_SHADOW,
      )}
    >
      <div
        className={cn(
          "box-border flex flex-wrap items-center justify-between gap-x-4 bg-bg-selected px-4 @min-[400px]:px-6",
          action ? "py-[18px]" : "py-3.5",
        )}
      >
        {line ? (
          <div className="min-w-0">
            {heading}
            <p className="m-0 text-body-small text-text-tertiary">{line}</p>
          </div>
        ) : (
          heading
        )}
        {/* Wrapped under the title, the action's words line up with it, not its padding. */}
        {action ? <div className="-ms-3.5 flex">{action}</div> : null}
      </div>
      {hasRows ? <ul className="m-0 list-none p-0">{children}</ul> : null}
      {empty && !hasRows ? (
        <div className="border-0 border-t border-solid border-border-default @min-[400px]:[--empty-row-x:24px]">
          {empty}
        </div>
      ) : null}
      {note ? (
        <p className="m-0 border-0 border-t border-solid border-border-default px-4 py-4 text-body-small @min-[400px]:px-6 text-text-tertiary">
          {note}
        </p>
      ) : null}
    </section>
  );
}
