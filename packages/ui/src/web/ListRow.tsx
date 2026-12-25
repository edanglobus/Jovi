// Web ListRow (design v4 web-today): one row of a GroupCard. A time and colored bar, or an avatar,
// then title and line, then what sits at the end. Wraps when narrow.
import type { ReactNode } from "react";
import { Avatar } from "./Avatar";
import { type BadgeTone, TONE_DOTS } from "./Badge";
import { cn } from "./cn";
import { NEWS_TONES, type NewsTone } from "./news";

export type ListRowTone = "neutral" | "warning";

export type ListRowProps = {
  title: string;
  line?: string;
  /** The line's color: warning for what can't wait. */
  tone?: ListRowTone;
  /** Before the title, like "9:00 AM". A row with a time has the smaller title. */
  time?: string;
  /** The colored bar after the time. The status must also be said in words (`end`). */
  bar?: BadgeTone;
  /** A person's name: their Avatar before the title. */
  avatar?: string;
  /** Badge or buttons. */
  end?: ReactNode;
  /** Money in its own column; null keeps the column empty so rows line up. */
  amount?: string | null;
  /** Colors the amount: good news green, bad news red. The words must say it too. */
  amountTone?: NewsTone;
  /** Opens the row: a press anywhere on it but on its `end` buttons. The title is the button. */
  onOpen?: (() => void) | undefined;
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

function Title({ onOpen, children }: { onOpen: ListRowProps["onOpen"]; children: string }) {
  if (!onOpen) return children;
  return (
    <button type="button" className={ROW_BUTTON} onClick={onOpen}>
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
}: {
  [K in "end" | "amount" | "amountTone" | "onOpen"]: ListRowProps[K];
}) {
  if (!end && amount === undefined) return null;
  return (
    <div
      className={cn(
        "ms-auto flex max-w-full flex-wrap items-center justify-end gap-x-4 gap-y-1",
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
  bar,
  avatar,
  end,
  amount,
  amountTone,
  onOpen,
}: ListRowProps) {
  const timed = time !== undefined;
  return (
    <li
      className={cn(
        "m-0 box-border flex flex-wrap items-center gap-x-4 gap-y-2 border-0 border-t border-solid border-border-default px-4 @min-[400px]:px-6",
        timed ? "py-3.5" : "py-[11px]",
        onOpen && "relative hover:bg-bg-hover",
      )}
    >
      {timed ? (
        <span className="w-18 shrink-0 text-body-small text-text-secondary tabular-nums">
          {time}
        </span>
      ) : null}
      {bar ? (
        <span
          aria-hidden="true"
          className={cn(
            "h-9 w-[3px] shrink-0 rounded-full",
            bar === "neutral" ? "bg-border-strong" : TONE_DOTS[bar],
          )}
        />
      ) : null}
      {/* The title already says the name. */}
      {avatar ? (
        <span aria-hidden="true" className="flex">
          <Avatar name={avatar} size="lg" />
        </span>
      ) : null}
      <div
        className={cn("min-w-0 flex-1 wrap-anywhere", timed || avatar ? "basis-24" : "basis-40")}
      >
        <p
          className={cn(
            "m-0 font-[500] text-text-primary",
            timed ? "text-body-small" : "text-body",
          )}
        >
          <Title onOpen={onOpen}>{title}</Title>
        </p>
        {line ? <p className={cn("m-0 text-body-small", LINE_TONES[tone])}>{line}</p> : null}
      </div>
      <RowEnd {...{ end, amount, amountTone, onOpen }} />
    </li>
  );
}
