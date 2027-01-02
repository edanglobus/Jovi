// Web JobListLine (design/v4/servlex-look, Jobs): one job of the whole list on one line: when, who, what and
// where, who has it, its step, the price and how it was paid. Beside an open job, or on a phone, the same
// takes two or three short lines. JobListHead names the columns while they stand on one line.
import type { ReactNode } from "react";
import { Checkbox } from "./Checkbox";
import { cn } from "./cn";
import { JobName } from "./JobName";
import { rowPress } from "./row-press";
import { Tooltip } from "./Tooltip";

const COLUMNS =
  "@min-[840px]:grid-cols-[84px_minmax(0,1.1fr)_minmax(0,1.25fr)_146px_112px_80px_112px]";
/** The same after a box to choose the line with. Only on one line: a phone has no room for it. */
const BOX_COLUMNS =
  "@min-[840px]:grid-cols-[24px_84px_minmax(0,1.1fr)_minmax(0,1.25fr)_146px_112px_80px_112px]";

/** The box a line is chosen with. */
export type LineBox = {
  label: string;
  isOn: boolean;
  /** Some of what it stands for are on. */
  isMixed?: boolean;
  onChange: (isOn: boolean) => void;
};

/** Null keeps the place of a line that can't be chosen. */
const BoxCell = ({ box }: { box: LineBox | null }) => (
  <span data-box="" className="hidden h-6 items-center @min-[840px]:flex">
    {box ? (
      <Checkbox
        label={box.label}
        hideLabel
        checked={box.isOn}
        indeterminate={box.isMixed ?? false}
        onCheckedChange={box.onChange}
      />
    ) : null}
  </span>
);

/** Room at the start of a line for its dots, and of the head over it. A touch screen has no dots, so no room. */
const DOTS_ROOM = "[@media(hover:hover)]:@min-[840px]:ps-8";

/**
 * The dots show only under the mouse, from the keyboard, or while their menu is open: on every line they make the
 * list busy. On two lines they stand under the time. A touch screen has none: the open job has the same actions.
 */
const Dots = ({ children }: { children: ReactNode }) => (
  <span
    data-more=""
    className="col-start-1 row-start-2 -my-1.5 -ms-1 hidden items-center justify-self-start opacity-0 has-focus-visible:opacity-100 has-data-popup-open:opacity-100 [@media(hover:hover)]:flex [@media(hover:hover)]:group-hover/line:opacity-100 @min-[840px]:absolute @min-[840px]:col-start-auto @min-[840px]:row-start-auto @min-[840px]:inset-y-0 @min-[840px]:start-0 @min-[840px]:m-0"
  >
    {children}
  </span>
);

export type JobListLineProps = {
  id?: string | undefined;
  time: string;
  title: string;
  /** "Lockout, 18 Linden Ave". */
  line?: string | undefined;
  /** Who has it: a TechCell. */
  who?: ReactNode;
  /** Where it stands: a StepCell. */
  step: ReactNode;
  price?: string | null | undefined;
  /** How it was paid: a PaidMark, or a button. */
  paid?: ReactNode;
  /** What else can be done with it, behind three dots that show under the mouse (B1027): a Menu. */
  menu?: ReactNode;
  /** Left out: no line of the list can be chosen. */
  box?: LineBox | null | undefined;
  /** Its panel shows beside the list. */
  isOpen?: boolean;
  /** Its new tech is being saved. */
  isMoving?: boolean;
  onOpen: () => void;
};

export function JobListLine({
  id,
  time,
  title,
  line,
  who,
  step,
  price,
  paid,
  menu,
  box,
  isOpen = false,
  isMoving = false,
  onOpen,
}: JobListLineProps) {
  return (
    // The customer's name is the keyboard way in.
    // biome-ignore lint/a11y/useKeyWithClickEvents: the name is a button
    <li
      id={id}
      onClick={rowPress(onOpen)}
      aria-busy={isMoving || undefined}
      className={cn(
        "group/line relative -mx-2 my-0 box-border grid cursor-pointer list-none grid-cols-[72px_minmax(0,1fr)_112px] items-center gap-x-3 gap-y-1.5 border-0 border-b border-solid border-border-default px-2 py-2 font-sans text-body-small text-text-primary transition-opacity motion-reduce:transition-none",
        "@min-[480px]:grid-cols-[72px_minmax(0,1fr)_146px_112px] @min-[840px]:min-h-11 @min-[840px]:py-1",
        box === undefined ? COLUMNS : BOX_COLUMNS,
        DOTS_ROOM,
        isOpen
          ? "rounded-control bg-bg-brand-selected"
          : box?.isOn
            ? "bg-bg-brand-selected"
            : "hover:bg-bg-hover",
        isMoving && "opacity-50",
      )}
    >
      {box === undefined ? null : <BoxCell box={box} />}
      <span className="whitespace-nowrap tabular-nums">{time}</span>
      <JobName title={title} isOpen={isOpen} onOpen={onOpen} />
      {menu ? <Dots>{menu}</Dots> : null}
      <Tooltip words={line ?? ""} onlyIfCut>
        <span className="order-2 col-start-2 min-w-0 truncate text-text-secondary @min-[840px]:order-none @min-[840px]:col-start-auto">
          {line}
        </span>
      </Tooltip>
      <span
        data-who=""
        className={cn(
          "order-4 col-start-2 flex min-w-0 @min-[480px]:order-1 @min-[480px]:col-start-3 @min-[840px]:order-none @min-[840px]:col-start-auto",
          !who && "hidden @min-[840px]:flex",
        )}
      >
        {who}
      </span>
      <span className="order-1 min-w-0 @min-[480px]:col-start-4 @min-[840px]:order-none @min-[840px]:col-start-auto">
        {step}
      </span>
      <span className="order-3 text-end @min-[480px]:order-4 @min-[480px]:col-start-4 @min-[840px]:col-start-auto whitespace-nowrap @min-[840px]:pe-2 tabular-nums @min-[840px]:order-none">
        {price}
      </span>
      <span
        className={cn(
          "order-5 col-start-3 min-w-0 @min-[480px]:order-3 @min-[840px]:order-none @min-[840px]:col-start-auto",
          !paid && "hidden @min-[840px]:block",
        )}
      >
        {paid}
      </span>
    </li>
  );
}

export type JobListHeadProps = {
  /** Time, customer, job, tech, step, price and money, in this order. */
  labels: readonly [string, string, string, string, string, string, string];
  /** Chooses every line that can be. */
  box?: LineBox | null | undefined;
};

const PRICE = 5;

/** The names are for the eye: each line says its own parts, so a screen reader skips them. */
export function JobListHead({ labels, box }: JobListHeadProps) {
  return (
    <div
      className={cn(
        "hidden items-center gap-x-3 font-sans text-body-small text-text-secondary @min-[840px]:grid",
        // It stays under the page's top, over the lines and their marks.
        "wide:sticky wide:top-(--page-top) wide:z-10 wide:-mx-2 wide:bg-(--page-fill,var(--color-bg-page)) wide:px-2 wide:py-1.5 pictured:[--page-fill:var(--color-bg-surface)]",
        box === undefined ? COLUMNS : BOX_COLUMNS,
        DOTS_ROOM,
      )}
    >
      {box === undefined ? null : <BoxCell box={box} />}
      {labels.map((label, index) => (
        <span
          key={label}
          aria-hidden="true"
          className={index === PRICE ? "pe-2 text-end" : undefined}
        >
          {label}
        </span>
      ))}
    </div>
  );
}
