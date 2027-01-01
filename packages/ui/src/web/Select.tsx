// Web Select: the Input's look over the browser's own list, so keys, screen readers and a phone's
// picker work as people know them.
import { type SelectHTMLAttributes, useId } from "react";
import { cn } from "./cn";
import { fieldLook, ROW_INPUT, useIsRow } from "./FieldCard";
import { FieldLine } from "./FieldLine";
import { Icon } from "./Icon";

export type SelectOption = {
  value: string;
  label: string;
  /** A title over it and the options after it with the same one. */
  group?: string;
};

export type SelectProps = Omit<
  SelectHTMLAttributes<HTMLSelectElement>,
  "children" | "multiple" | "size"
> & {
  label: string;
  options: readonly SelectOption[];
  /** A short line under the field; an error takes its place. */
  hint?: string;
  /** Error text under the field; marks the field invalid and is read out at once. */
  error?: string | undefined;
  /** The request field the error is about (`data-error` on its line). */
  errorPath?: string;
};

const BOX =
  "m-0 box-border h-10 w-full rounded-control border border-solid border-border-strong bg-bg-surface ps-3 pe-9 font-sans text-body-small text-text-primary outline-none focus:border-border-brand focus:ring-4 focus:ring-focus-ring disabled:opacity-50";

const optionOf = ({ value, label }: SelectOption) => (
  <option key={value} value={value}>
    {label}
  </option>
);

/** The options in order; neighbours with one group stand under its title. */
function Options({ options }: { options: readonly SelectOption[] }) {
  const parts: { group: string | undefined; options: SelectOption[] }[] = [];
  for (const option of options) {
    const last = parts.at(-1);
    if (last && last.group === option.group) last.options.push(option);
    else parts.push({ group: option.group, options: [option] });
  }
  return parts.map(({ group, options: inPart }) =>
    group === undefined ? (
      inPart.map(optionOf)
    ) : (
      <optgroup key={group} label={group}>
        {inPart.map(optionOf)}
      </optgroup>
    ),
  );
}

export function Select({
  label,
  options,
  hint,
  error,
  errorPath,
  id,
  className,
  ...props
}: SelectProps) {
  const isRow = useIsRow();
  const look = fieldLook(isRow);
  const ownId = useId();
  const fieldId = id ?? ownId;
  const lineId = error ? `${fieldId}-error` : hint ? `${fieldId}-hint` : undefined;
  return (
    <div className={cn("flex flex-col gap-1.5 font-sans", look.around, className)}>
      <label htmlFor={fieldId} className={look.label}>
        {label}
      </label>
      <div className="relative">
        <select
          id={fieldId}
          aria-invalid={error ? true : undefined}
          aria-describedby={lineId}
          className={cn(
            "cursor-pointer appearance-none disabled:cursor-default",
            isRow ? cn(ROW_INPUT, "h-6 pe-6") : BOX,
            error && !isRow && "border-status-danger",
          )}
          {...props}
        >
          <Options options={options} />
        </select>
        {/* The forward chevron turned down; it mirrors in right-to-left, so it turns the other way. */}
        <span
          aria-hidden="true"
          className={cn(
            "pointer-events-none absolute inset-y-0 flex items-center text-fg-icon",
            isRow ? "end-0" : "end-3",
          )}
        >
          <span className="flex rotate-90 rtl:-rotate-90">
            <Icon name="chevron-forward" size={16} />
          </span>
        </span>
      </div>
      <FieldLine id={lineId} {...{ hint, error, errorPath }} />
    </div>
  );
}
