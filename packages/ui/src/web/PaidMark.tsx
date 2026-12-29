// Web PaidMark: how a job was paid, only words beside its price. The step of a job is a solid cell
// (StepCell), so the two are never taken for one another.
import type { StepColor } from "@jovi/shared";
import { cn } from "./cn";
import { STEP_WORDS } from "./step-classes";

/** `done` is paid: plain words. The rest say in color what is still open. */
export type PaidMarkProps = { color: StepColor; children: string };

export function PaidMark({ color, children }: PaidMarkProps) {
  return (
    <span
      title={children}
      className={cn(
        "block min-w-0 truncate font-sans text-body-small",
        color === "done" ? "text-text-primary" : STEP_WORDS[color],
      )}
    >
      {children}
    </span>
  );
}
