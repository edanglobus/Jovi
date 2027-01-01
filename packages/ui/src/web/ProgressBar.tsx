// Web ProgressBar (design v4 web-today-get-started): how far a checklist is. The words beside it say
// the same, so it shows none of its own.
import { cn } from "./cn";

export type ProgressBarProps = {
  /** Names it for screen readers. */
  label: string;
  /** How many are done, from 0 to `max`. */
  value: number;
  max: number;
  /** One piece for each of a small `max`, so the ones to go can be counted. */
  steps?: boolean;
};

export function ProgressBar({ label, value, max, steps = false }: ProgressBarProps) {
  return (
    <div
      role="progressbar"
      aria-label={label}
      aria-valuemin={0}
      aria-valuenow={value}
      aria-valuemax={max}
      className={steps ? "m-0 flex h-2 gap-1.5" : LINE}
    >
      {steps ? (
        Array.from({ length: max }, (_, index) => index + 1).map((step) => (
          <span
            key={step}
            className={cn(
              "flex-1 rounded-full",
              step <= value ? "bg-text-primary look:bg-fg-brand" : "bg-border-default",
            )}
          />
        ))
      ) : (
        <div
          className="h-full rounded-full bg-text-primary look:bg-fg-brand transition-[width] duration-300 ease-out motion-reduce:transition-none"
          style={{ width: `${(value / max) * 100}%` }}
        />
      )}
    </div>
  );
}

const LINE = "m-0 h-1.5 overflow-clip rounded-full bg-bg-selected";
