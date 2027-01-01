// Web Checkbox on Base UI (role, aria-checked, Space). A native button with a sibling label:
// an enclosing label would click the hidden input twice. The 16 px box sits in a 24 px target.
import { Checkbox as Base } from "@base-ui/react/checkbox";
import { type ComponentProps, useId } from "react";
import { cn } from "./cn";
import { Icon } from "./Icon";

/** Native props (`name`, `required`, `aria-*`) reach the box; `className` styles the row. */
export type CheckboxProps = Omit<
  ComponentProps<typeof Base.Root>,
  "id" | "className" | "render" | "nativeButton" | "children" | "onCheckedChange"
> & {
  label: string;
  /** Keeps the label for screen readers only (a table row's box). */
  hideLabel?: boolean;
  /** A short line under the label. */
  hint?: string;
  checked?: boolean;
  defaultChecked?: boolean;
  onCheckedChange?: (checked: boolean) => void;
  disabled?: boolean;
  /** Some, not all, picked (a table's select-all box): `aria-checked="mixed"`, minus icon. */
  indeterminate?: boolean;
  className?: string;
};

export function Checkbox({
  label,
  hideLabel,
  hint,
  onCheckedChange,
  disabled,
  indeterminate,
  className,
  ...props
}: CheckboxProps) {
  const id = useId();
  const hintId = hint ? `${id}-hint` : undefined;
  const box = (
    <span
      className={cn(
        "inline-flex items-center gap-2 font-sans text-body-small text-text-primary",
        disabled && "opacity-50",
        className,
      )}
    >
      <Base.Root
        aria-describedby={hintId}
        {...props}
        id={id}
        disabled={disabled}
        indeterminate={indeterminate}
        nativeButton
        render={<button type="button" />}
        onCheckedChange={onCheckedChange ? (checked) => onCheckedChange(checked) : undefined}
        className="group m-0 inline-flex size-6 shrink-0 cursor-pointer items-center justify-center border-0 bg-transparent p-0 outline-none disabled:cursor-default"
      >
        <span
          className={cn(
            "box-border flex size-4 min-h-[14px] min-w-[14px] items-center justify-center rounded-[4px] border border-border-strong bg-bg-surface text-text-on-action",
            "group-data-checked:border-fg-brand group-data-checked:bg-fg-brand group-data-indeterminate:border-fg-brand group-data-indeterminate:bg-fg-brand",
            "group-focus-visible:ring-4 group-focus-visible:ring-focus-ring",
          )}
        >
          <Base.Indicator className="flex data-unchecked:not-data-indeterminate:hidden">
            <Icon name={indeterminate ? "minus" : "check"} size={12} />
          </Base.Indicator>
        </span>
      </Base.Root>
      <label
        htmlFor={id}
        className={cn(disabled ? "cursor-default" : "cursor-pointer", hideLabel && "sr-only")}
      >
        {label}
      </label>
    </span>
  );
  if (!hint) return box;
  return (
    <span className="flex flex-col items-start font-sans">
      {box}
      <span id={hintId} className="ps-8 text-caption font-[400] text-text-tertiary">
        {hint}
      </span>
    </span>
  );
}
