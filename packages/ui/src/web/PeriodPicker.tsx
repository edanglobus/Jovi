// Web PeriodPicker (design v4 insights): the shown month in one pill, a step back and forward at its
// ends, a Menu of all of them from the month itself.
import { cn } from "./cn";
import { LINE_SHADOW } from "./layer";
import { Menu, type MenuItem } from "./Menu";
import { type PeriodStep, StepButton } from "./StepButton";

export type PeriodPickerProps = {
  /** Names the menu's button, before the value ("Month"). */
  label: string;
  /** What shows, as "December 2026". */
  value: string;
  items: MenuItem[];
  back: PeriodStep;
  forward: PeriodStep;
  open?: boolean;
  onOpenChange?: (open: boolean) => void;
};

export function PeriodPicker({
  label,
  value,
  items,
  back,
  forward,
  open,
  onOpenChange,
}: PeriodPickerProps) {
  return (
    <div
      className={cn(
        "box-border inline-flex h-10 items-center gap-0.5 rounded-full border border-solid border-border-strong bg-bg-surface px-1 font-sans",
        LINE_SHADOW,
      )}
    >
      <StepButton step={back} icon="chevron-back" />
      <Menu
        label={label}
        items={items}
        {...(open !== undefined && { open })}
        {...(onOpenChange && { onOpenChange })}
        trigger={
          <button
            type="button"
            aria-label={`${label}: ${value}`}
            className="m-0 h-8 cursor-pointer rounded-full border-0 bg-transparent px-2 font-sans text-label whitespace-nowrap text-text-primary tabular-nums outline-none hover:bg-bg-selected focus-visible:ring-4 focus-visible:ring-focus-ring data-popup-open:bg-bg-selected"
          >
            {value}
          </button>
        }
      />
      <StepButton step={forward} icon="chevron-forward" />
    </div>
  );
}
