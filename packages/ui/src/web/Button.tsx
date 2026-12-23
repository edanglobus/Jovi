// Web Button (Figma 287:448): white pill, four variants, three sizes. Same props as the phone (B350).
import type { ButtonHTMLAttributes, Ref } from "react";
import type { IconName } from "../icons/names";
import { cn } from "./cn";
import { Icon } from "./Icon";
import { LINE_SHADOW, PRESS_SPRING, RAISED_SHADOW } from "./layer";

export type ButtonVariant = "primary" | "secondary" | "tertiary" | "destructive";
export type ButtonSize = "sm" | "md" | "xl";

export type ButtonProps = ButtonHTMLAttributes<HTMLButtonElement> & {
  /** primary (white, ink border, one per view), secondary (white, gray line), tertiary (blue, no fill), destructive (red). */
  variant?: ButtonVariant;
  /** sm 36 px, md 40 px, xl 48 px (the phone's size). */
  size?: ButtonSize;
  /** Icon before the label. */
  icon?: IconName;
  ref?: Ref<HTMLButtonElement>;
};

// Press sets its fill too (`active:`): a touch screen has no hover.
const VARIANTS: Record<ButtonVariant, string> = {
  primary: `border-text-primary bg-bg-surface font-[600] text-text-primary hover:bg-bg-selected active:bg-bg-selected ${RAISED_SHADOW}`,
  secondary: `border-border-strong bg-bg-surface font-[500] text-text-secondary hover:bg-bg-selected active:bg-bg-selected aria-pressed:bg-bg-selected aria-pressed:text-text-primary ${LINE_SHADOW}`,
  tertiary:
    "bg-transparent font-[600] text-text-link hover:bg-bg-brand-subtle active:bg-bg-brand-subtle",
  destructive:
    "bg-action-destructive font-[600] text-text-on-action hover:bg-action-destructive-pressed disabled:opacity-50",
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

/** The icon before the label, sized for the button. */
export const buttonIcon = (icon: IconName | undefined, size: ButtonSize) =>
  icon ? <Icon name={icon} size={size === "sm" ? 16 : 20} /> : null;

export function Button({
  variant = "primary",
  size = "md",
  icon,
  type = "button",
  className,
  children,
  ...props
}: ButtonProps) {
  return (
    <button type={type} className={buttonClasses(variant, size, className)} {...props}>
      {buttonIcon(icon, size)}
      {children}
    </button>
  );
}
