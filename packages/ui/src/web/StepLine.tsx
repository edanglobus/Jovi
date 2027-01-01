// Web StepLine (design/v4/servlex-look, a job's panel): the job's steps as the logo's line, the phone's
// twin. Passed steps are a thick line with their time, the one it is at is bold in its color, the next is a gray dot,
// later ones a gray line.
import type { StepColor } from "@jovi/shared";
import { cn } from "./cn";
import { STEP_FILL, STEP_WORDS } from "./step-classes";

export type LineStep = {
  label: string;
  color: StepColor;
  /** When it was passed: "11:08 AM". */
  time?: string | undefined;
};

export type StepLineProps = {
  /** All a screen reader hears: "On the way since 11:08 AM. Next: Arrived". */
  label: string;
  steps: readonly LineStep[];
  /** How many are passed. */
  passed: number;
};

export function StepLine({ label, steps, passed }: StepLineProps) {
  return (
    <div
      role="img"
      aria-label={label}
      className="m-0 box-border grid auto-cols-fr grid-flow-col gap-1.5 rounded-sheet bg-bg-hover px-4 pt-4 pb-3 font-sans"
    >
      {steps.map((step, index) => {
        const isPassed = index < passed;
        const isNow = index === passed - 1;
        return (
          <div key={step.label} className="min-w-0">
            <div
              className={cn(
                "mb-2 h-2.5 rounded-full",
                isPassed ? STEP_FILL[step.color] : "bg-border-default",
                index === passed && "w-2.5",
              )}
            />
            <div
              className={cn(
                "text-caption",
                isNow ? cn("font-[600]", STEP_WORDS[step.color]) : "text-text-secondary",
              )}
            >
              {step.label}
            </div>
            {/* Keeps its line, so nothing moves when a time comes. */}
            <div className="min-h-5 text-label text-text-primary tabular-nums">
              {isPassed ? step.time : null}
            </div>
          </div>
        );
      })}
    </div>
  );
}
