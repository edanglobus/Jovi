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
  className?: string;
};

export function Segmented<T extends string>({
  label,
  options,
  onValueChange,
  className,
  ...props
}: SegmentedProps<T>) {
  return (
    <RadioGroup
      {...props}
      aria-label={label}
      onValueChange={onValueChange ? (value) => onValueChange(value as T) : undefined}
      className={cn(
        "box-border inline-flex flex-wrap gap-0.5 rounded-control bg-bg-selected p-0.5 font-sans",
        className,
      )}
    >
      {options.map((option) => (
        <Radio.Root
          key={option.value}
          value={option.value}
          className={cn(
            "box-border inline-flex h-8 cursor-pointer select-none items-center justify-center rounded-badge border border-transparent px-3 text-label text-text-secondary outline-none",
            "hover:text-text-primary focus-visible:ring-4 focus-visible:ring-focus-ring data-disabled:cursor-default data-disabled:opacity-50",
            "data-checked:border-border-default data-checked:bg-bg-surface data-checked:text-text-primary",
          )}
        >
          {option.label}
        </Radio.Root>
      ))}
    </RadioGroup>
  );
}
