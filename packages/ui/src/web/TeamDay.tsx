// Web TeamDay (design/v4/servlex-look, Today): one person's day beside the jobs. Where they are now, and
// their jobs as pieces of one line with the time now across it. A job can be dropped on it (the page's work).

import type { StepColor } from "@jovi/shared";
import type { HTMLAttributes, Ref } from "react";
import { Avatar } from "./Avatar";
import { cn } from "./cn";
import { STEP_FILL, STEP_WORDS } from "./step-classes";

export type TeamDayBar = {
  id: string;
  /** Percent of the day shown. */
  start: number;
  width: number;
  color: StepColor;
};

export type TeamDayProps = Omit<HTMLAttributes<HTMLDivElement>, "children" | "color"> & {
  name: string;
  /** Shown for `name` ("You"). */
  shownName?: string;
  /** Where they are: "At Lucy Hale's", "Next at 1:00 PM". */
  line: string;
  /** The line's color, for who is late. */
  color?: StepColor;
  bars: readonly TeamDayBar[];
  /** Percent of the day shown; null: not in it. */
  now: number | null;
  /** A job is held over it. */
  isOver?: boolean;
  ref?: Ref<HTMLDivElement>;
};

export function TeamDay({
  name,
  shownName = name,
  line,
  color,
  bars,
  now,
  isOver = false,
  className,
  ...props
}: TeamDayProps) {
  return (
    <div
      {...props}
      className={cn(
        "m-0 box-border rounded-[14px] bg-bg-hover px-3.5 phone:bg-bg-card py-2.5 font-sans outline-2 outline-transparent outline-solid",
        isOver && "bg-bg-brand-selected outline-border-brand",
        className,
      )}
    >
      <div className="flex items-center gap-2.5">
        <span aria-hidden="true" className="flex">
          <Avatar name={name} />
        </span>
        <div className="min-w-0">
          <p className="m-0 truncate text-label text-text-primary">{shownName}</p>
          <p
            className={cn(
              "m-0 truncate text-caption font-[400]",
              color ? STEP_WORDS[color] : "text-text-secondary",
            )}
          >
            {line}
          </p>
        </div>
      </div>
      {/* The jobs are in the list beside it, in words. */}
      <div aria-hidden="true" className="relative mt-2 h-2.5 rounded-full bg-bg-selected">
        {bars.map((bar) => (
          <span
            key={bar.id}
            style={{ insetInlineStart: `${bar.start}%`, inlineSize: `${bar.width}%` }}
            className={cn("absolute inset-y-0 min-w-2.5 rounded-full", STEP_FILL[bar.color])}
          />
        ))}
        {now === null ? null : (
          <span
            style={{ insetInlineStart: `${now}%` }}
            className="absolute -inset-y-1 w-0.5 rounded-full bg-text-primary"
          />
        )}
      </div>
    </div>
  );
}
