// Web Input (Figma 287:36): 40 high (lg 48), radius 8. A label always names it (hide it, never drop it).
import { type InputHTMLAttributes, type ReactNode, useId } from "react";
import type { IconName } from "../icons/names";
import { cn } from "./cn";
import { Icon } from "./Icon";

export type InputProps = Omit<InputHTMLAttributes<HTMLInputElement>, "size"> & {
  label: string;
  /** Keeps the label for screen readers only (a search box with a placeholder). */
  hideLabel?: boolean;
  /** Icon at the start, e.g. search. */
  icon?: IconName;
  /** md 40 px, lg 48 px with 16 px text (a page with one form). */
  size?: "md" | "lg";
  /** A short line under the field; an error takes its place. */
  hint?: string;
  /** Error text under the field; marks the field invalid and is read out at once. */
  error?: string;
  /** Across from the label, e.g. a "Forgot password?" link. Tab reaches it after the field. */
  labelEnd?: ReactNode;
  /** Inside the field at the end, e.g. Show. Needs its own room: keep it to one short word. */
  end?: ReactNode;
};

export function Input({
  label,
  hideLabel,
  icon,
  size = "md",
  hint,
  error,
  labelEnd,
  end,
  id,
  className,
  "aria-describedby": describedBy,
  ...props
}: InputProps) {
  const ownId = useId();
  const inputId = id ?? ownId;
  const lineId = error ? `${inputId}-error` : hint ? `${inputId}-hint` : undefined;
  // Keep the caller's link and add ours, never drop one.
  const describedByAll = [describedBy, lineId].filter(Boolean).join(" ");
  return (
    <div className={cn("relative flex flex-col gap-1.5 font-sans", className)}>
      <label
        id={`${inputId}-label`}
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
            "m-0 box-border w-full rounded-control border border-border-strong bg-bg-surface font-sans text-text-primary outline-none",
            size === "lg" ? "h-12 px-3.5 text-body" : "h-10 px-3 text-body-small",
            "placeholder:text-text-placeholder focus:border-border-brand focus:ring-4 focus:ring-focus-ring disabled:opacity-50",
            icon && "ps-10",
            end && "pe-18",
            error && "border-status-danger",
          )}
          {...props}
        />
        {end !== undefined ? (
          <span className="absolute inset-y-0 end-3 flex items-center">{end}</span>
        ) : null}
      </div>
      {labelEnd !== undefined ? (
        <span className="absolute end-0 top-0 flex h-5 items-center">{labelEnd}</span>
      ) : null}
      <InputLine id={lineId} hint={hint} error={error} />
    </div>
  );
}

type InputLineProps = { [Key in "id" | "hint" | "error"]: string | undefined };

/** The one line under a field: its error, else its hint. Textarea has the same. */
export function InputLine({ id, hint, error }: InputLineProps) {
  if (error) {
    return (
      <p id={id} role="alert" className="m-0 text-caption text-status-danger">
        {error}
      </p>
    );
  }
  return hint ? (
    <p id={id} className="m-0 text-caption font-[400] text-text-tertiary">
      {hint}
    </p>
  ) : null;
}
