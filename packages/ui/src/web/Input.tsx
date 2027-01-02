// Web Input (Figma 287:36): 40 high (lg 48), radius 8, a search box a pill. A label always names it (hide it, never drop it).
import { type InputHTMLAttributes, type ReactNode, useId } from "react";
import type { IconName } from "../icons/names";
import { cn } from "./cn";
import { ROW_INPUT, useFieldLook } from "./FieldCard";
import { FieldLine } from "./FieldLine";
import { Icon } from "./Icon";

export type InputProps = Omit<InputHTMLAttributes<HTMLInputElement>, "size"> & {
  label: string;
  /** Keeps the label for screen readers only (a search box with a placeholder). */
  hideLabel?: boolean;
  /** Icon at the start, e.g. search. */
  icon?: IconName;
  /** One sign inside the field at the start, e.g. "$" before an amount. */
  start?: string;
  /** A control inside the field at the start, 72 px wide, e.g. a country code. */
  before?: ReactNode;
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

const BOX =
  "m-0 box-border w-full border border-border-strong bg-bg-surface font-sans text-text-primary outline-none placeholder:text-text-quaternary focus:border-border-brand focus:ring-4 focus:ring-focus-ring disabled:opacity-50";
const SIZES = { md: "h-10 px-3 text-body-small", lg: "h-12 px-3.5 text-body" };

const boxLook = ({
  isRow,
  type,
  size,
  error,
}: { isRow: boolean } & Pick<InputProps, "type" | "error"> & { size: "md" | "lg" }) =>
  isRow
    ? cn(ROW_INPUT, "h-6")
    : cn(BOX, cornerOf(type), SIZES[size], error && "border-status-danger");

type BeforeProps = { icon: IconName | undefined; start: string | undefined };

const roomBefore = (icon: IconName | undefined, start: string | undefined) =>
  icon ? "ps-10" : start && "ps-5 max-[600px]:ps-5.5";

/** A card's row starts at its edge, so the code stands closer to the number. */
const roomOfCode = (isRow: boolean) =>
  isRow ? { field: "ps-16", code: "w-14" } : { field: "ps-20", code: "w-18" };

/** The icon or the sign inside the field; the label says what the field is. */
function Before({ icon, start }: BeforeProps) {
  if (!icon && !start) return null;
  return (
    <span
      aria-hidden="true"
      className={cn(
        "pointer-events-none absolute start-3 top-1/2 flex -translate-y-1/2",
        icon ? "text-fg-icon" : "text-body-small text-text-primary max-[600px]:text-body",
      )}
    >
      {icon ? <Icon name={icon} size={18} /> : start}
    </span>
  );
}

export function Input({
  label,
  hideLabel,
  icon,
  start,
  before,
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
  const look = useFieldLook();
  const { isRow } = look;
  const ownId = useId();
  const inputId = id ?? ownId;
  const lineId = error ? `${inputId}-error` : hint ? `${inputId}-hint` : undefined;
  // Keep the caller's link and add ours, never drop one.
  const describedByAll = [describedBy, lineId].filter(Boolean).join(" ");
  return (
    <div className={cn("relative flex flex-col gap-1.5 font-sans", look.around, className)}>
      <label
        id={`${inputId}-label`}
        htmlFor={inputId}
        className={cn(look.label, hideLabel && "sr-only")}
      >
        {label}
      </label>
      <div className="relative">
        <Before icon={icon} start={start} />
        <input
          id={inputId}
          type={type}
          aria-invalid={error ? true : undefined}
          aria-describedby={describedByAll || undefined}
          className={cn(
            boxLook({ isRow, type, size, error }),
            align === "end" && "text-end tabular-nums",
            roomBefore(icon, start),
            end && "pe-18",
            before && roomOfCode(isRow).field,
          )}
          {...props}
        />
        {before !== undefined ? (
          <span className={cn("absolute inset-y-0 start-0 flex", roomOfCode(isRow).code)}>
            {before}
          </span>
        ) : null}
        {end !== undefined ? (
          <span className="absolute inset-y-0 end-3 flex items-center">{end}</span>
        ) : null}
      </div>
      {labelEnd !== undefined ? (
        <span className={cn("absolute flex h-5 items-center", look.corner)}>{labelEnd}</span>
      ) : null}
      <FieldLine id={lineId} {...{ hint, error, errorPath }} />
    </div>
  );
}
