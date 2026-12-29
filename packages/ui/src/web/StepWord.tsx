// Web StepWord (design/v4/servlex-look/22-today-colors-web.webp): a step in words of its color, where a solid
// cell would be too much: a tech's line in Team, a job in a customer's panel.
import type { StepColor } from "@jovi/shared";
import { cn } from "./cn";
import { STEP_WORDS } from "./step-classes";

export type StepWordProps = { color: StepColor; children: string };

export function StepWord({ color, children }: StepWordProps) {
  return (
    <span
      className={cn(
        "font-sans text-body-small font-[600] whitespace-nowrap tabular-nums",
        STEP_WORDS[color],
      )}
    >
      {children}
    </span>
  );
}
