// Web Textarea (design v0-release web-estimate, "Note to customer"): the Input's look, more lines.
import { type TextareaHTMLAttributes, useId } from "react";
import { cn } from "./cn";
import { fieldLook, ROW_INPUT, useIsRow } from "./FieldCard";
import { FieldLine } from "./FieldLine";

export type TextareaProps = TextareaHTMLAttributes<HTMLTextAreaElement> & {
  label: string;
  /** A short line under the field; an error takes its place. */
  hint?: string;
  /** Error text under the field; marks the field invalid and is read out at once. */
  error?: string | undefined;
  /** The request field the error is about (`data-error` on its line). */
  errorPath?: string;
};

const BOX =
  "m-0 box-border w-full resize-y rounded-control border border-border-strong bg-bg-surface px-3 py-2.5 font-sans text-body-small text-text-primary outline-none placeholder:text-text-quaternary focus:border-border-brand focus:ring-4 focus:ring-focus-ring disabled:opacity-50";

export function Textarea({
  label,
  hint,
  error,
  errorPath,
  id,
  rows,
  className,
  ...props
}: TextareaProps) {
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
      <textarea
        id={fieldId}
        rows={rows ?? (isRow ? 2 : 3)}
        aria-invalid={error ? true : undefined}
        aria-describedby={lineId}
        className={cn(
          isRow ? cn(ROW_INPUT, "resize-none pt-0.5 [field-sizing:content]") : BOX,
          error && !isRow && "border-status-danger",
        )}
        {...props}
      />
      <FieldLine id={lineId} {...{ hint, error, errorPath }} />
    </div>
  );
}
