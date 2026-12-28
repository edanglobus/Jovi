// Web Badge (Figma 287:36): a colored dot and plain text, no fill (Ledger: status only).
import type { HTMLAttributes } from "react";
import { cn } from "./cn";

export type BadgeTone = "success" | "warning" | "error" | "info" | "neutral";

export type BadgeProps = HTMLAttributes<HTMLSpanElement> & {
  /** The status color of the dot; the label stays gray. */
  tone?: BadgeTone;
  /** A ring, not a full dot (On the way, B481). */
  hollow?: boolean | undefined;
};

/** The dot color per tone (Toast uses the same dots). */
export const TONE_DOTS: Record<BadgeTone, string> = {
  success: "bg-status-success",
  warning: "bg-status-warning",
  error: "bg-status-danger",
  info: "bg-status-info",
  neutral: "bg-status-neutral",
};

const TONE_RINGS: Record<BadgeTone, string> = {
  success: "border-status-success",
  warning: "border-status-warning",
  error: "border-status-danger",
  info: "border-status-info",
  neutral: "border-status-neutral",
};

/** The dot alone, for a title that says the status itself. */
export function StatusMark({ tone, hollow }: { tone: BadgeTone; hollow?: boolean | undefined }) {
  return (
    <span
      aria-hidden="true"
      className={cn(
        "block size-1.5 shrink-0 rounded-full",
        hollow ? `box-border border-[1.5px] border-solid ${TONE_RINGS[tone]}` : TONE_DOTS[tone],
      )}
    />
  );
}

export function Badge({
  tone = "neutral",
  hollow = false,
  className,
  children,
  ...props
}: BadgeProps) {
  return (
    <span
      className={cn(
        "inline-flex items-center gap-1.5 whitespace-nowrap font-sans text-caption text-text-secondary",
        className,
      )}
      {...props}
    >
      <StatusMark {...{ tone, hollow }} />
      {children}
    </span>
  );
}
