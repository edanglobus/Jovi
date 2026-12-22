// Web Input (Figma 287:36): 40 high, radius 8. A label always names it (hide it, never drop it).
import { type InputHTMLAttributes, useId } from "react";
import type { IconName } from "../icons/names";
import { cn } from "./cn";
import { Icon } from "./Icon";

export type InputProps = Omit<InputHTMLAttributes<HTMLInputElement>, "size"> & {
  label: string;
  /** Keeps the label for screen readers only (a search box with a placeholder). */
  hideLabel?: boolean;
  /** Icon at the start, e.g. search. */
  icon?: IconName;
  /** Error text under the field; marks the field invalid. */
  error?: string;
};

export function Input({
  label,
  hideLabel,
  icon,
  error,
  id,
  className,
  "aria-describedby": describedBy,
  ...props
}: InputProps) {
  const ownId = useId();
  const inputId = id ?? ownId;
  const errorId = `${inputId}-error`;
  // Keep the caller's hint and add the error link, never drop one.
  const describedByAll = [describedBy, error ? errorId : undefined].filter(Boolean).join(" ");
  return (
    <div className={cn("flex flex-col gap-1.5 font-sans", className)}>
      <label
        htmlFor={inputId}
        className={cn("text-label text-text-primary", hideLabel && "sr-only")}
      >
        {label}
      </label>
      <div className="relative">
        {icon ? (
          <span className="pointer-events-none absolute start-3 top-1/2 flex -translate-y-1/2 text-fg-icon">
            <Icon name={icon} size={18} />
          </span>
        ) : null}
        <input
          id={inputId}
          aria-invalid={error ? true : undefined}
          aria-describedby={describedByAll || undefined}
          className={cn(
            "m-0 box-border h-10 w-full rounded-control border border-border-strong bg-bg-surface px-3 font-sans text-body-small text-text-primary outline-none",
            "placeholder:text-text-placeholder focus:border-border-brand focus:ring-4 focus:ring-focus-ring disabled:opacity-50",
            icon && "ps-10",
            error && "border-status-danger",
          )}
          {...props}
        />
      </div>
      {error ? (
        <p id={errorId} className="m-0 text-caption text-status-danger">
          {error}
        </p>
      ) : null}
    </div>
  );
}
