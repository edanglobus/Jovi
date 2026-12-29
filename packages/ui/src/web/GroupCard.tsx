// Web GroupCard (design v4 web-today): a title on a gray band, then ListRows with a line between.
import type { StepColor } from "@jovi/shared";
import { Children, type ReactElement, type ReactNode, useId } from "react";
import { cn } from "./cn";
import { FLAT, FLAT_PAGE, LINE_SHADOW } from "./layer";
import { STEP_WORDS } from "./step-classes";

export type GroupCardProps = {
  title: string;
  /** The title in a step's color (design/v4/servlex-look). */
  titleStep?: StepColor;
  /** Beside the title, gray: "$281.00". */
  total?: string;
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

/** In the new look the title stands on the page and only the rows are in the gray group. */
const GROUP = cn(
  FLAT,
  "flat:overflow-clip flat:rounded-sheet flat:border-0 flat:*:first:border-t-0",
);

export function GroupCard({
  title,
  titleStep,
  total,
  line,
  action,
  children,
  note,
  empty,
}: GroupCardProps) {
  const titleId = useId();
  const hasRows = Children.toArray(children).length > 0;
  const heading = (
    <h2
      id={titleId}
      className={cn(
        "m-0 text-body font-[600] flat:text-label flat:phone:text-title",
        titleStep ? STEP_WORDS[titleStep] : "text-text-primary",
      )}
    >
      {title}
    </h2>
  );
  const named = total ? (
    <div className="flex items-baseline gap-2">
      {heading}
      <span className="text-body-small text-text-secondary tabular-nums">{total}</span>
    </div>
  ) : (
    heading
  );
  return (
    <section
      aria-labelledby={titleId}
      className={cn(
        "@container m-0 box-border overflow-clip rounded-sheet border border-border-default bg-bg-card font-sans",
        LINE_SHADOW,
        FLAT_PAGE,
        "flat:rounded-none flat:border-0",
      )}
    >
      <div
        className={cn(
          "box-border flex flex-wrap items-center justify-between gap-x-4 bg-bg-selected px-4 @min-[400px]:px-6 flat:min-h-9 flat:bg-transparent flat:px-0 flat:pt-0 flat:pb-1.5 flat:phone:px-1",
          action ? "py-[18px]" : "py-3.5",
        )}
      >
        {line ? (
          <div className="min-w-0">
            {named}
            <p className="m-0 text-body-small text-text-tertiary">{line}</p>
          </div>
        ) : (
          named
        )}
        {/* Wrapped under the title, the action's words line up with it, not its padding. */}
        {action ? <div className="-ms-3.5 flex">{action}</div> : null}
      </div>
      {hasRows ? <ul className={cn("m-0 list-none p-0", GROUP)}>{children}</ul> : null}
      {empty && !hasRows ? (
        <div
          className={cn(
            "border-0 border-t border-solid border-border-default @min-[400px]:[--empty-row-x:24px]",
            GROUP,
          )}
        >
          {empty}
        </div>
      ) : null}
      {note ? (
        <p className="m-0 border-0 border-t border-solid border-border-default px-4 py-4 text-body-small @min-[400px]:px-6 text-text-tertiary flat:border-0 flat:px-0 flat:py-1.5">
          {note}
        </p>
      ) : null}
    </section>
  );
}
