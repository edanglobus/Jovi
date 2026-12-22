// Web Textarea (design/v4/v0-release/web-help.png): the Input's look for more than one line. Pulled
// taller by its corner, never wider.
import { type TextareaHTMLAttributes, useId } from "react";
import { cn } from "./cn";
import { InputLine } from "./Input";

export type TextareaProps = TextareaHTMLAttributes<HTMLTextAreaElement> & {
  label: string;
  /** A short line under the field; an error takes its place. */
  hint?: string;
  /** Error text under the field; marks the field invalid and is read out at once. */
  error?: string;
};

export function Textarea({ label, hint, error, id, className, ...props }: TextareaProps) {
  const ownId = useId();
  const fieldId = id ?? ownId;
  const lineId = error || hint ? `${fieldId}-line` : undefined;
  return (
    <div className={cn("flex flex-col gap-1.5 font-sans", className)}>
      <label htmlFor={fieldId} className="text-label text-text-primary">
        {label}
      </label>
      <textarea
        rows={4}
        {...props}
        id={fieldId}
        aria-invalid={error ? true : undefined}
        aria-describedby={lineId}
        className={cn(
          "m-0 box-border block min-h-24 w-full resize-y rounded-control border border-border-strong bg-bg-surface px-3 py-2.5 font-sans text-body-small text-text-primary outline-none",
          "placeholder:text-text-placeholder focus:border-border-brand focus:ring-4 focus:ring-focus-ring disabled:opacity-50",
          error && "border-status-danger",
        )}
      />
      <InputLine id={lineId} hint={hint} error={error} />
    </div>
  );
}
