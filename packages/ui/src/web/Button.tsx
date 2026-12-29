// Web Button (Figma 287:448, blue since spec 2026-12-27-0140): a pill with the phone's props (B350).
import type { ButtonHTMLAttributes, MouseEvent, Ref } from "react";
import type { IconName } from "../icons/names";
import { cn } from "./cn";
import { Icon } from "./Icon";
import { LINE_SHADOW, PRESS_SPRING, RAISED_SHADOW } from "./layer";
import { Tooltip } from "./Tooltip";

export type ButtonVariant =
  | "primary"
  | "secondary"
  | "tertiary"
  | "soft"
  | "destructive"
  | "quietDestructive";
export type ButtonSize = "sm" | "md" | "xl";

export type ButtonProps = ButtonHTMLAttributes<HTMLButtonElement> & {
  /** primary (blue, the next step, one per view), secondary (white, gray line; the new look: gray with no line, white in a dialog), tertiary (blue, no fill), soft (blue on pale blue: leads to the next step), destructive (red). */
  variant?: ButtonVariant;
  /** sm 36 px, md 40 px, xl 48 px (the phone's size). */
  size?: ButtonSize;
  /** Icon before the label. */
  icon?: IconName;
  /** A spinner in the icon's place; a press does nothing, and the focus stays. */
  loading?: boolean;
  /** The label while it works ("Closing"). */
  loadingLabel?: string;
  ref?: Ref<HTMLButtonElement>;
};

/** Secondary in the new look (design/v4/servlex-look 36). A dialog is gray, so there it is white. */
const GRAY =
  "look:border-transparent look:bg-(--pill-fill,var(--color-bg-selected)) look:font-[600] look:text-text-primary look:shadow-none look:hover:bg-border-default look:active:bg-border-default look:aria-pressed:bg-action-primary look:aria-pressed:text-text-on-action look:aria-pressed:hover:bg-action-primary look:in-data-dialog:bg-bg-surface look:in-data-dialog:hover:bg-bg-selected";

// Press sets its fill too (`active:`): a touch screen has no hover.
const VARIANTS: Record<ButtonVariant, string> = {
  // The ring alone is too faint around blue, so a line stands off it.
  // Off it is gray, not faded: a faded blue still looks like the next step.
  primary: `border-transparent bg-action-primary focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-text-link focus-visible:outline-solid font-[600] text-text-on-action hover:bg-action-primary-hover active:bg-action-primary-hover disabled:bg-border-default disabled:text-text-tertiary disabled:opacity-100 not-aria-busy:aria-disabled:bg-border-default not-aria-busy:aria-disabled:text-text-tertiary not-aria-busy:aria-disabled:opacity-100 ${RAISED_SHADOW}`,
  secondary: `border-border-strong bg-bg-surface font-[500] text-text-secondary hover:bg-bg-selected active:bg-bg-selected aria-pressed:bg-bg-selected aria-pressed:text-text-primary ${LINE_SHADOW} ${GRAY}`,
  tertiary:
    "bg-transparent font-[600] text-text-link hover:bg-bg-brand-subtle active:bg-bg-brand-subtle",
  soft: "bg-status-info-bg font-[600] text-text-link hover:bg-bg-brand-subtle active:bg-bg-brand-subtle",
  destructive:
    "bg-action-destructive font-[600] text-text-on-action hover:bg-action-destructive-pressed disabled:opacity-50",
  quietDestructive:
    "bg-transparent font-[600] text-status-danger hover:bg-status-danger-bg active:bg-status-danger-bg disabled:opacity-50",
};

const SIZES: Record<ButtonSize, string> = {
  sm: "h-9 px-3.5 text-label",
  md: "h-10 px-4 text-label",
  xl: "h-12 px-5 text-body",
};

/** The button's look, shared with ButtonLink. */
export const buttonClasses = (variant: ButtonVariant, size: ButtonSize, className?: string) =>
  cn(
    "m-0 box-border inline-flex cursor-pointer select-none items-center justify-center gap-2 whitespace-nowrap rounded-full border border-transparent font-sans outline-none",
    PRESS_SPRING,
    "active:scale-[0.97] motion-reduce:transition-none motion-reduce:active:scale-100",
    "focus-visible:ring-4 focus-visible:ring-focus-ring disabled:pointer-events-none disabled:opacity-45",
    // Off but still focused, as a "Today" that was just pressed.
    "aria-disabled:cursor-default aria-disabled:opacity-45 aria-disabled:active:scale-100",
    VARIANTS[variant],
    SIZES[size],
    className,
  );

/** Works: as it looks at rest, though a press does nothing. */
const WORKING = "aria-disabled:opacity-100";

function Spinner({ size }: { size: ButtonSize }) {
  return (
    <span
      aria-hidden="true"
      className={cn(
        "box-border shrink-0 animate-[button-spin_800ms_linear_infinite] rounded-full border-2 border-solid border-current border-e-transparent motion-reduce:animate-none",
        size === "sm" ? "size-4" : "size-5",
      )}
    />
  );
}

/** The icon before the label, sized for the button. */
export const buttonIcon = (icon: IconName | undefined, size: ButtonSize) =>
  icon ? <Icon name={icon} size={size === "sm" ? 16 : 20} /> : null;

export function Button({
  variant = "primary",
  size = "md",
  icon,
  loading = false,
  loadingLabel,
  type = "button",
  className,
  children,
  disabled,
  onClick,
  ...props
}: ButtonProps) {
  // Not `disabled`, also when that is given: it would drop the focus.
  const busy = loading && {
    "aria-busy": true,
    "aria-disabled": true,
    ...(loadingLabel ? { "aria-label": undefined } : {}),
    // A submit button sends its form on a click.
    onClick: (event: MouseEvent<HTMLButtonElement>) => event.preventDefault(),
  };
  const button = (
    <button
      type={type}
      className={buttonClasses(variant, size, cn(loading && WORKING, className))}
      disabled={disabled && !loading}
      onClick={onClick}
      {...props}
      {...busy}
    >
      {loading ? <Spinner size={size} /> : buttonIcon(icon, size)}
      {loading ? (loadingLabel ?? children) : children}
    </button>
  );
  const name = props["aria-label"];
  // Only an icon to see: its name shows on hover.
  return children === undefined && name ? <Tooltip words={name}>{button}</Tooltip> : button;
}
