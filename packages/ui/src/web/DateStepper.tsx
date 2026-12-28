// Web DateStepper (design v4 web-calendar): the shown day or week between two arrows.
import { cn } from "./cn";
import { LINE_SHADOW } from "./layer";
import { type PeriodStep, StepButton } from "./StepButton";

export type DateStepperProps = {
  /** "Tuesday, December 22"; read out when an arrow changes it. */
  title: string;
  back: PeriodStep;
  forward: PeriodStep;
};

export function DateStepper({ title, back, forward }: DateStepperProps) {
  return (
    <div
      className={cn(
        "box-border inline-flex h-10 max-w-full items-center rounded-full border border-solid border-border-strong bg-bg-surface px-1 font-sans",
        LINE_SHADOW,
      )}
    >
      <StepButton step={back} icon="chevron-back" />
      {/* As wide as most dates, so the arrows stay under the pointer from one press to the next. */}
      <h2
        aria-live="polite"
        className="m-0 min-w-[180px] truncate max-[600px]:min-w-0 px-2 text-center text-label text-text-primary tabular-nums"
      >
        {title}
      </h2>
      <StepButton step={forward} icon="chevron-forward" />
    </div>
  );
}
