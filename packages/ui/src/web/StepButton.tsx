// The round arrow of PeriodPicker and DateStepper: one step back or forward.
import { cn } from "./cn";
import { Icon } from "./Icon";
import { ICON_BUTTON } from "./layer";
import { Tooltip } from "./Tooltip";

export type PeriodStep = {
  /** Read aloud, as "Earlier month". */
  label: string;
  /** Left out: nothing further that way, the arrow is off. */
  onPress?: (() => void) | undefined;
};

export function StepButton({
  step,
  icon,
}: {
  step: PeriodStep;
  icon: "chevron-back" | "chevron-forward";
}) {
  const off = step.onPress === undefined;
  return (
    <Tooltip words={step.label}>
      <button
        type="button"
        aria-label={step.label}
        // Not `disabled`: the focus stays on the arrow that reached the end.
        aria-disabled={off}
        onClick={step.onPress}
        className={cn(
          ICON_BUTTON,
          "text-text-secondary",
          off && "cursor-default opacity-35 hover:bg-transparent hover:text-text-secondary",
        )}
      >
        <Icon name={icon} size={16} />
      </button>
    </Tooltip>
  );
}
