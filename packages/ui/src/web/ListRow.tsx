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
};

const LINE_TONES: Record<ListRowTone, string> = {
  neutral: "text-text-tertiary",
  warning: "text-status-warning",
};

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
}: ListRowProps) {
  const timed = time !== undefined;
  return (
    <li
      className={cn(
        "m-0 box-border flex flex-wrap items-center gap-x-4 gap-y-2 border-0 border-t border-solid border-border-default px-4 @min-[400px]:px-6",
        timed ? "py-3.5" : "py-[11px]",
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
          {title}
        </p>
        {line ? <p className={cn("m-0 text-body-small", LINE_TONES[tone])}>{line}</p> : null}
      </div>
      {end || amount !== undefined ? (
        <div className="ms-auto flex max-w-full flex-wrap items-center justify-end gap-x-4 gap-y-1">
          {end}
          {amount === undefined ? null : <Amount tone={amountTone}>{amount}</Amount>}
        </div>
      ) : null}
    </li>
  );
}
