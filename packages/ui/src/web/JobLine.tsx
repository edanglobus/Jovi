// Web JobLine (design/v4/servlex-look, Today): one job of the day on one line: when, who, what and where,
// who has it, the price and a solid cell. With little room the last three go under the first ones.
import type { HTMLAttributes, ReactNode } from "react";
import { cn } from "./cn";

export type JobLineProps = Omit<HTMLAttributes<HTMLLIElement>, "title" | "children"> & {
  time: string;
  title: string;
  /** "You": the person who reads it does the job. */
  mark?: string | undefined;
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
  line,
  who,
  price,
  cell,
  onOpen,
  isMoving = false,
  className,
  ...props
}: JobLineProps) {
  const name = <span className="block truncate">{title}</span>;
  return (
    <li
      {...props}
      aria-busy={isMoving || undefined}
      className={cn(
        "m-0 box-border grid list-none grid-cols-[76px_minmax(0,1fr)_auto] items-center gap-x-3 gap-y-1.5 border-0 border-b border-solid border-border-default py-2 font-sans text-body-small text-text-primary transition-opacity motion-reduce:transition-none",
        "@min-[600px]:min-h-11 @min-[600px]:grid-cols-[76px_minmax(0,1fr)_minmax(0,1.25fr)_112px_64px_118px] @min-[600px]:py-1",
        props.draggable && "cursor-grab active:cursor-grabbing",
        isMoving && "opacity-50",
        className,
      )}
    >
      <span className="whitespace-nowrap tabular-nums">{time}</span>
      <span className="flex min-w-0 items-center gap-2">
        {onOpen ? (
          <button
            type="button"
            onClick={onOpen}
            className="m-0 min-w-0 cursor-pointer rounded-control border-0 bg-transparent p-0 text-start font-sans text-label text-text-primary outline-none hover:underline focus-visible:ring-4 focus-visible:ring-focus-ring"
          >
            {name}
          </button>
        ) : (
          <span className="min-w-0 text-label">{name}</span>
        )}
        {mark ? (
          <span className="shrink-0 rounded-full bg-bg-brand-selected px-2 text-caption leading-5 font-[600] text-text-link">
            {mark}
          </span>
        ) : null}
      </span>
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
