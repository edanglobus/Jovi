// Web JobRow (design/v4/servlex-look/19-compare-phone-and-browser.webp): a job in a phone's window, as the phone app has
// it: who, a line under it, then the time or money over a word, or one button. StepCard is the card it stands in.

import type { StepColor } from "@jovi/shared";
import { Children, type HTMLAttributes, type ReactNode, useId } from "react";
import { cn } from "./cn";
import { LiveDot } from "./LiveDot";
import { STEP_WORDS } from "./step-classes";

export type JobRowProps = Omit<HTMLAttributes<HTMLLIElement>, "title" | "children"> & {
  title: string;
  /** "You": the person who reads it does the job. */
  mark?: string | undefined;
  /** It is under way right now: a green dot after the title, read as these words ("Live now"). */
  live?: string | undefined;
  line?: string | undefined;
  /** The line says why it needs a look: red for not paid. */
  lineColor?: StepColor | undefined;
  /** "1:00 PM" or "$240", and under it who has it or the step's word. */
  end?:
    | { top?: string | undefined; under?: string | undefined; underColor?: StepColor | undefined }
    | undefined;
  /** In place of `end`, so the line has to say the time or the money: one small button. */
  action?: ReactNode;
  onOpen?: (() => void) | undefined;
  /** It is on its way to a tech. */
  isMoving?: boolean;
};

export function JobRow({
  title,
  mark,
  live,
  line,
  lineColor,
  end,
  action,
  onOpen,
  isMoving = false,
  className,
  ...props
}: JobRowProps) {
  const name = "min-w-0 truncate text-body font-[600] text-text-primary";
  return (
    <li
      {...props}
      aria-busy={isMoving || undefined}
      className={cn(
        "relative m-0 box-border flex min-h-15 list-none items-center gap-3 px-4 py-2 font-sans transition-opacity motion-reduce:transition-none",
        "not-first:before:absolute not-first:before:inset-x-4 not-first:before:top-0 not-first:before:h-px not-first:before:bg-border-default not-first:before:content-['']",
        isMoving && "opacity-50",
        className,
      )}
    >
      <div className="min-w-0 flex-1">
        <p className="m-0 flex min-w-0 items-center gap-2">
          {onOpen ? (
            // The whole row is its press area.
            <button
              type="button"
              onClick={onOpen}
              className={cn(
                name,
                "m-0 cursor-pointer border-0 bg-transparent p-0 text-start font-sans outline-none after:absolute after:inset-0 after:content-[''] focus-visible:after:ring-4 focus-visible:after:ring-focus-ring focus-visible:after:ring-inset",
              )}
            >
              {title}
            </button>
          ) : (
            <span className={name}>{title}</span>
          )}
          {live ? <LiveDot words={live} /> : null}
          {mark ? (
            <span className="shrink-0 rounded-full bg-bg-brand-selected px-2 text-caption leading-5 font-[600] text-text-link">
              {mark}
            </span>
          ) : null}
        </p>
        {line ? (
          <p
            className={cn(
              "m-0 truncate text-body-small",
              lineColor ? STEP_WORDS[lineColor] : "text-text-tertiary",
            )}
          >
            {line}
          </p>
        ) : null}
      </div>
      {action ? <span className="relative z-10 flex shrink-0">{action}</span> : null}
      {end && !action ? <End {...end} /> : null}
    </li>
  );
}

function End({ top, under, underColor }: NonNullable<JobRowProps["end"]>) {
  return (
    <div className="max-w-[45%] shrink-0 text-end">
      {top ? <p className="m-0 text-body text-text-primary tabular-nums">{top}</p> : null}
      {under ? (
        <p
          className={cn(
            "m-0 truncate text-body-small",
            underColor ? STEP_WORDS[underColor] : "text-text-tertiary",
          )}
        >
          {under}
        </p>
      ) : null}
    </div>
  );
}

export type StepCardProps = {
  title: string;
  /** Left out: black, for what is at no step ("Tomorrow"). */
  color?: StepColor | undefined;
  /** At the end of the title's line: "8 jobs". */
  end?: string | undefined;
  /** JobRows. */
  children: ReactNode;
  /** Under the rows: "Show 4 more". */
  more?: { label: string; onPress: () => void } | undefined;
};

/** A title in the color of its step, then its rows in one white card. */
export function StepCard({ title, color, end, children, more }: StepCardProps) {
  const id = useId();
  return (
    <section aria-labelledby={id} className="m-0 grid min-w-0 grid-cols-1 gap-2 font-sans">
      <div className="flex items-baseline justify-between gap-3 px-1">
        <h2
          id={id}
          className={cn(
            "m-0 text-title leading-6",
            color ? STEP_WORDS[color] : "text-text-primary",
          )}
        >
          {title}
        </h2>
        {end ? (
          <span className="text-body-small text-text-secondary tabular-nums">{end}</span>
        ) : null}
      </div>
      <div className="overflow-clip rounded-sheet bg-bg-card [--pill-fill:var(--color-bg-selected)]">
        {Children.count(children) > 0 ? <ul className="m-0 p-0">{children}</ul> : null}
        {more ? (
          <button
            type="button"
            onClick={more.onPress}
            className="relative m-0 flex min-h-11 w-full cursor-pointer items-center justify-center border-0 bg-transparent px-4 font-sans text-body font-[500] text-text-link outline-none before:absolute before:inset-x-4 before:top-0 before:h-px before:bg-border-default before:content-[''] focus-visible:ring-4 focus-visible:ring-focus-ring focus-visible:ring-inset"
          >
            {more.label}
          </button>
        ) : null}
      </div>
    </section>
  );
}
