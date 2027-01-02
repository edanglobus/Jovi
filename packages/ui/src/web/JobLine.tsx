// Web JobLine (design/v4/servlex-look, Today): one job of the day on one line: when, who, what and where,
// who has it, the price and a solid cell. With little room the last three go under the first ones.
import type { HTMLAttributes, ReactNode } from "react";
import { cn } from "./cn";
import { JobName } from "./JobName";
import { rowPress } from "./row-press";

export type JobLineProps = Omit<HTMLAttributes<HTMLLIElement>, "title" | "children"> & {
  time: string;
  title: string;
  /** "You": the person who reads it does the job. */
  mark?: string | undefined;
  /** It is under way right now: a green dot after the title, read as these words ("Live now"). */
  live?: string | undefined;
  /** "Lockout, 18 Linden Ave". */
  line?: string | undefined;
  /** Who has it: a TechCell, or a button. */
  who?: ReactNode;
  price?: string | null | undefined;
  /** How late, how it was paid: a StepCell. */
  cell?: ReactNode;
  onOpen?: (() => void) | undefined;
  /** It is on its way to a tech: held, or being sent. */
  isMoving?: boolean;
};

export function JobLine({
  time,
  title,
  mark,
  live,
  line,
  who,
  price,
  cell,
  onOpen,
  isMoving = false,
  className,
  ...props
}: JobLineProps) {
  return (
    // The customer's name is the keyboard way in.
    // biome-ignore lint/a11y/useKeyWithClickEvents: the name is a button
    <li
      onClick={onOpen && rowPress(onOpen)}
      {...props}
      aria-busy={isMoving || undefined}
      className={cn(
        "m-0 box-border grid list-none grid-cols-[76px_minmax(0,1fr)_auto] items-center gap-x-3 gap-y-1.5 border-0 border-b border-solid border-border-default py-2 font-sans text-body-small text-text-primary transition-opacity motion-reduce:transition-none",
        "@min-[600px]:min-h-11 @min-[600px]:grid-cols-[76px_minmax(0,1fr)_minmax(0,1.25fr)_126px_64px_118px] @min-[600px]:py-1 @min-[700px]:grid-cols-[76px_minmax(0,1fr)_minmax(0,1.25fr)_152px_72px_118px]",
        // Room around the words of the pointed row; the list takes it back from the page.
        onOpen && "cursor-pointer px-2 hover:bg-bg-hover",
        props.draggable && "active:cursor-grabbing",
        isMoving && "opacity-50",
        className,
      )}
    >
      <span className="whitespace-nowrap tabular-nums">{time}</span>
      <JobName title={title} mark={mark} live={live} onOpen={onOpen} />
      <span className="order-1 col-span-2 col-start-2 min-w-0 truncate text-text-secondary @min-[600px]:order-none @min-[600px]:col-span-1 @min-[600px]:col-start-auto">
        {line}
      </span>
      <span className="order-2 col-start-2 flex min-w-0 @min-[600px]:order-none @min-[600px]:col-start-auto">
        {who}
      </span>
      <span className="text-end whitespace-nowrap tabular-nums">{price}</span>
      <span className="order-2 min-w-0 @min-[600px]:order-none">{cell}</span>
    </li>
  );
}
