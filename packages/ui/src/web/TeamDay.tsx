// Web TeamDay (design/v4/servlex-look, Today): one person's day beside the jobs. Where they are now, and
// their jobs as pieces of one line with the time now across it. TeamDayHours moves the line. A job can be dropped on it (the page's work).

import type { StepColor } from "@jovi/shared";
import type { HTMLAttributes, Ref } from "react";
import { Avatar } from "./Avatar";
import { cn } from "./cn";
import { STEP_FILL, STEP_WORDS } from "./step-classes";
import { DAY_SHIFT, DAY_WIDTH } from "./TeamDayHours";

export type TeamDayBar = {
  id: string;
  /** Percent of the 24 hours. */
  start: number;
  width: number;
  color: StepColor;
};

/** A whole day on one line, without hours to move: a cell of a table. The words are beside it. */
export function DayLine({ bars, now }: Pick<TeamDayProps, "bars" | "now">) {
  return (
    <div
      aria-hidden="true"
      className="relative min-w-40 py-1 before:absolute before:inset-x-0 before:inset-y-1 before:rounded-full before:bg-bg-selected before:content-['']"
    >
      <Pieces bars={bars} now={now} />
    </div>
  );
}

/** The jobs, and the time now across them. */
function Pieces({ bars, now, style }: Pick<TeamDayProps, "bars" | "now" | "style">) {
  return (
    <div className="relative h-2.5" style={style}>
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
  );
}

export type TeamDayProps = Omit<HTMLAttributes<HTMLDivElement>, "children" | "color"> & {
  name: string;
  /** Shown for `name` ("You"). */
  shownName?: string;
  /** Where they are: "At Lucy Hale's", "Next at 1:00 PM". */
  line: string;
  /** The line's color, for who is late. */
  color?: StepColor;
  bars: readonly TeamDayBar[];
  /** Percent of the 24 hours; null: another day. */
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
      <div
        aria-hidden="true"
        className="relative mt-1 overflow-hidden py-1 before:absolute before:inset-x-0 before:inset-y-1 before:rounded-full before:bg-bg-selected before:content-['']"
      >
        <Pieces
          bars={bars}
          now={now}
          style={{
            inlineSize: DAY_WIDTH,
            transform: `translateX(calc(var(${DAY_SHIFT}, 0%) * -1))`,
          }}
        />
      </div>
    </div>
  );
}
