// Web ChartCard (design v4 screens-ledger): a white card with a title, a line and one chart.
import { type ReactElement, type ReactNode, useId } from "react";
import { cn } from "./cn";
import { LINE_SHADOW } from "./layer";

export type ChartCardHeadProps = {
  title: string;
  /** What the chart says, in words. */
  line?: string | null;
  /** At the end (a secondary Button). */
  action?: ReactElement | null;
  /** The heading's id, for `aria-labelledby`. */
  titleId?: string;
};

export type ChartCardProps = Omit<ChartCardHeadProps, "titleId"> & { children: ReactNode };

/** The card's title row; also a DataTable's `header`. */
export function ChartCardHead({ title, line, action, titleId }: ChartCardHeadProps) {
  return (
    <div className="flex flex-wrap items-start justify-between gap-x-4 gap-y-3 font-sans">
      <div className="min-w-0 flex-1 basis-60 wrap-anywhere">
        <h2 id={titleId} className="m-0 text-body font-[600] text-text-primary">
          {title}
        </h2>
        {line ? <p className="m-0 text-body-small text-text-tertiary">{line}</p> : null}
      </div>
      {action}
    </div>
  );
}

export function ChartCard({ children, ...head }: ChartCardProps) {
  const titleId = useId();
  return (
    <section
      aria-labelledby={titleId}
      className={cn(
        "@container m-0 box-border min-w-0 rounded-sheet border border-border-default bg-bg-surface font-sans",
        LINE_SHADOW,
      )}
    >
      <div className="flex flex-col gap-5 p-4 @min-[400px]:p-6">
        <ChartCardHead {...head} titleId={titleId} />
        {children}
      </div>
    </section>
  );
}
