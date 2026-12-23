// Web Input (Figma 287:36): 40 high (lg 48), radius 8, a search box a pill. A label always names it (hide it, never drop it).
import { type InputHTMLAttributes, type ReactNode, useId } from "react";
import type { IconName } from "../icons/names";
import { cn } from "./cn";
import { FieldLine } from "./FieldLine";
import { Icon } from "./Icon";

export type InputProps = Omit<InputHTMLAttributes<HTMLInputElement>, "size"> & {
  label: string;
  /** Keeps the label for screen readers only (a search box with a placeholder). */
  hideLabel?: boolean;
  /** Icon at the start, e.g. search. */
  icon?: IconName;
  /** md 40 px, lg 48 px with 16 px text (a page with one form). */
  size?: "md" | "lg";
  /** `end`: numbers and money, so their digits line up. */
  align?: "start" | "end";
  /** A short line under the field; an error takes its place. */
  hint?: string;
  /** Error text under the field; marks the field invalid and is read out at once. */
  error?: string | undefined;
  /** The request field the error is about (`data-error` on its line). */
  errorPath?: string;
  /** Across from the label, e.g. a "Forgot password?" link. Tab reaches it after the field. */
  labelEnd?: ReactNode;
  /** Inside the field at the end, e.g. Show. Needs its own room: keep it to one short word. */
  end?: ReactNode;
};

/** A search box is a pill, like the buttons by it (Figma 327:2679). */
const cornerOf = (type: string | undefined) =>
  type === "search" ? "rounded-full" : "rounded-control";

export function Input({
  label,
  hideLabel,
  icon,
  size = "md",
  align = "start",
  hint,
  error,
  errorPath,
  labelEnd,
  end,
  id,
  type,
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
          type={type}
          aria-invalid={error ? true : undefined}
          aria-describedby={describedByAll || undefined}
          className={cn(
            "m-0 box-border w-full border border-border-strong bg-bg-surface font-sans text-text-primary outline-none",
            cornerOf(type),
            size === "lg" ? "h-12 px-3.5 text-body" : "h-10 px-3 text-body-small",
            "placeholder:text-text-placeholder focus:border-border-brand focus:ring-4 focus:ring-focus-ring disabled:opacity-50",
            align === "end" && "text-end tabular-nums",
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
      <FieldLine id={lineId} {...{ hint, error, errorPath }} />
    </div>
  );
}
