// Web PeriodPicker (design v4 insights): the shown month in one pill, a step back and forward at its
// ends, a Menu of all of them from the month itself.
import { cn } from "./cn";
import { Icon } from "./Icon";
import { ICON_BUTTON, LINE_SHADOW } from "./layer";
import { Menu, type MenuItem } from "./Menu";

export type PeriodStep = {
  /** Read aloud, as "Earlier month". */
  label: string;
  /** Left out: nothing further that way, the arrow is off. */
  onPress?: (() => void) | undefined;
};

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
      <Step step={back} icon="chevron-back" />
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
      <Step step={forward} icon="chevron-forward" />
    </div>
  );
}

function Step({ step, icon }: { step: PeriodStep; icon: "chevron-back" | "chevron-forward" }) {
  const off = step.onPress === undefined;
  return (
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
  );
}
