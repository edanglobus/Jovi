// Web Segmented control on Base UI's radio group: arrow keys move the pick, one tab stop.
import { Radio } from "@base-ui/react/radio";
import { RadioGroup } from "@base-ui/react/radio-group";
import type { ComponentProps } from "react";
import { cn } from "./cn";

export type SegmentedOption<T extends string> = { value: T; label: string };

/** Native props (`name`, `required`, `aria-*`) reach the group. */
export type SegmentedProps<T extends string> = Omit<
  ComponentProps<typeof RadioGroup>,
  "className" | "render" | "children" | "value" | "defaultValue" | "onValueChange"
> & {
  /** Names the group for screen readers, e.g. "Range". */
  label: string;
  options: readonly SegmentedOption<T>[];
  /** `null`: nothing is picked. */
  value?: T | null;
  defaultValue?: T;
  onValueChange?: (value: T) => void;
  disabled?: boolean;
  /** Equal parts over the full width, on a gray track (a form's row). */
  fill?: boolean;
  className?: string;
};

// The ring is as wide as the padding, since a scrolling box cuts what is outside it.
const GROUP = {
  pill: "inline-flex rounded-full border-border-default bg-bg-surface",
  fill: "flex w-full rounded-control border-transparent bg-bg-selected",
};
const PART = {
  pill: "shrink-0 rounded-full px-3 text-text-secondary data-checked:border-border-default",
  // The parts are equal until a word needs more; then only that part grows.
  fill: "min-w-max flex-[1_0_0] rounded-badge px-2 font-[500] text-text-tertiary data-checked:font-[600]",
};

export function Segmented<T extends string>({
  label,
  options,
  onValueChange,
  fill = false,
  className,
  ...props
}: SegmentedProps<T>) {
  const look = fill ? "fill" : "pill";
  return (
    <RadioGroup
      {...props}
      aria-label={label}
      onValueChange={onValueChange ? (value) => onValueChange(value as T) : undefined}
      className={cn(
        // One line always: with no room it scrolls sideways, it never wraps.
        "box-border max-w-full gap-0.5 scroll-px-[3px] overflow-x-auto border border-solid p-[3px] font-sans [scrollbar-width:none]",
        GROUP[look],
        className,
      )}
    >
      {options.map((option) => (
        <Radio.Root
          key={option.value}
          value={option.value}
          className={cn(
            "box-border inline-flex h-8 cursor-pointer select-none items-center justify-center whitespace-nowrap border border-solid border-transparent text-label outline-none",
            "hover:text-text-primary focus-visible:ring-[3px] focus-visible:ring-focus-ring data-disabled:cursor-default data-disabled:opacity-50",
            "data-checked:bg-bg-surface data-checked:text-text-primary data-checked:shadow-[0_1px_2px_color-mix(in_oklab,var(--color-text-primary)_12%,transparent)]",
            PART[look],
          )}
        >
          {option.label}
        </Radio.Root>
      ))}
    </RadioGroup>
  );
}
