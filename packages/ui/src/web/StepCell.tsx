// Web StepCell (design/v4/servlex-look): a step, or how a job was paid, as a solid cell of a row. The word
// is always there: the color alone says nothing to some people.
import type { StepColor } from "@jovi/shared";
import { cn } from "./cn";
import { STEP_FILL } from "./step-classes";

export type StepCellProps = { color: StepColor; children: string };

export function StepCell({ color, children }: StepCellProps) {
  return (
    <span
      title={children}
      className={cn(
        "box-border block w-full truncate rounded-control px-2.5 py-1.5 text-center font-sans text-caption font-[600] text-step-on",
        STEP_FILL[color],
      )}
    >
      {children}
    </span>
  );
}
