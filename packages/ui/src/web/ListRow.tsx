// Web ListRow (design v4 web-today): one row of a GroupCard. A time or an avatar,
// then title and line, then what sits at the end. Wraps when narrow.
import type { ReactNode } from "react";
import { Avatar } from "./Avatar";
import { cn } from "./cn";
import { ROW_HOVER } from "./layer";
import { NEWS_TONES, type NewsTone } from "./news";

export type ListRowTone = "neutral" | "warning";

export type ListRowProps = {
  title: string;
  line?: string;
  /** The line's color: warning for what can't wait. */
  tone?: ListRowTone;
  /** Before the title, like "9:00 AM". A row with a time has the smaller title. */
  time?: string;
  /** A person's name: their Avatar before the title. */
  avatar?: string;
  /** Badge or buttons. */
  end?: ReactNode;
  /** In a phone's window everything stays on one line, without the avatar: a long name ends in three dots. */
  isTight?: boolean;
  /** At a computer the line stands beside the title, in a list of short ones. */
  isInline?: boolean;
  /** Money in its own column; null keeps the column empty so rows line up. */
  amount?: string | null;
  /** Colors the amount: good news green, bad news red. The words must say it too. */
  amountTone?: NewsTone;
  /** Opens the row: a press anywhere on it but on its `end` buttons. The title is the button. */
  onOpen?: (() => void) | undefined;
  /** What it opens shows beside the list. */
  isOpen?: boolean;
};

const LINE_TONES: Record<ListRowTone, string> = {
  neutral: "text-text-tertiary",
  warning: "text-status-warning",
};

/** The title's press area is the whole row, so the row holds one button and not a list of them. */
const ROW_BUTTON =
  "m-0 cursor-pointer border-0 bg-transparent p-0 text-start text-inherit [font:inherit] outline-none after:absolute after:inset-0 after:content-[''] focus-visible:after:ring-4 focus-visible:after:ring-inset focus-visible:after:ring-focus-ring";

function Amount({ tone, children }: { tone: NewsTone | undefined; children: string | null }) {
  return (
    <span
      className={cn(
        "min-w-22 truncate text-end text-body-small font-[500] tabular-nums",
        tone ? NEWS_TONES[tone] : "text-text-primary",
      )}
    >
      {children}
    </span>
  );
}

function Title({
  onOpen,
  isOpen,
  isTight,
  children,
}: Pick<ListRowProps, "onOpen" | "isOpen" | "isTight"> & { children: string }) {
  if (!onOpen) return children;
  return (
    <button
      type="button"
      aria-current={isOpen || undefined}
      // A button is one box in its line: the line's three dots don't reach into it.
      className={cn(ROW_BUTTON, isTight && "max-[600px]:max-w-full max-[600px]:truncate")}
      onClick={onOpen}
    >
      {children}
    </button>
  );
}

/** Badge, buttons and money. In a row that opens they lie over its press area: only their own
 * buttons take a press, the rest opens the row. */
function RowEnd({
  end,
  amount,
  amountTone,
  onOpen,
  isTight,
}: {
  [K in "end" | "amount" | "amountTone" | "onOpen" | "isTight"]: ListRowProps[K];
}) {
  if (!end && amount === undefined) return null;
  return (
    <div
      className={cn(
        "ms-auto flex max-w-full flex-wrap items-center justify-end gap-x-4 gap-y-1",
        isTight && "max-[600px]:shrink-0 max-[600px]:flex-nowrap max-[600px]:gap-x-3",
        onOpen &&
          "pointer-events-none relative z-10 [&_a]:pointer-events-auto [&_button]:pointer-events-auto",
      )}
    >
      {end}
      {amount === undefined ? null : <Amount tone={amountTone}>{amount}</Amount>}
    </div>
  );
}

export function ListRow({
  title,
  line,
  tone = "neutral",
  time,
  avatar,
  end,
  amount,
  amountTone,
  onOpen,
  isOpen = false,
  isTight = false,
  isInline = false,
}: ListRowProps) {
  const timed = time !== undefined;
  return (
    <li
      className={cn(
        "m-0 box-border flex flex-wrap items-center gap-x-4 gap-y-2 border-0 border-t border-solid border-border-default flat:first:border-transparent px-4 @min-[400px]:px-6",
        timed ? "py-3.5" : "py-[11px]",
        isInline && "wide:py-2",
        isTight && "max-[600px]:flex-nowrap max-[600px]:gap-x-3 max-[600px]:[&_p]:truncate",
        onOpen && ["relative", isOpen ? "bg-bg-brand-subtle flat:bg-bg-brand-selected" : ROW_HOVER],
      )}
    >
      {timed ? (
        <span className="w-18 shrink-0 text-body-small text-text-secondary tabular-nums">
          {time}
        </span>
      ) : null}
      {/* The title already says the name. */}
      {avatar ? (
        <span aria-hidden="true" className={cn("flex", isTight && "max-[600px]:hidden")}>
          <Avatar name={avatar} size="lg" />
        </span>
      ) : null}
      <div
        className={cn(
          "min-w-0 flex-1 wrap-anywhere",
          timed || avatar ? "basis-24" : "basis-40",
          isInline && "wide:flex wide:flex-wrap wide:items-baseline wide:gap-x-2.5",
        )}
      >
        <p
          className={cn(
            "m-0 font-[500] text-text-primary",
            timed ? "text-body-small" : "text-body",
          )}
        >
          <Title onOpen={onOpen} isOpen={isOpen} isTight={isTight}>
            {title}
          </Title>
        </p>
        {line ? <p className={cn("m-0 text-body-small", LINE_TONES[tone])}>{line}</p> : null}
      </div>
      <RowEnd {...{ end, amount, amountTone, onOpen, isTight }} />
    </li>
  );
}
