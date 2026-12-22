// Web Button (Figma 287:36): pill, four variants, three sizes. Same props as the phone (B350).
import type { ButtonHTMLAttributes } from "react";
import type { IconName } from "../icons/names";
import { cn } from "./cn";
import { Icon } from "./Icon";

export type ButtonVariant = "primary" | "secondary" | "tertiary" | "destructive";
export type ButtonSize = "sm" | "md" | "xl";

export type ButtonProps = ButtonHTMLAttributes<HTMLButtonElement> & {
  /** primary (ink, one per view), secondary (white, line), tertiary (no fill), destructive. */
  variant?: ButtonVariant;
  /** sm 36 px, md 40 px, xl 48 px (the phone's size). */
  size?: ButtonSize;
  /** Icon before the label. */
  icon?: IconName;
};

const VARIANTS: Record<ButtonVariant, string> = {
  primary: "bg-action-primary text-text-on-action hover:bg-action-primary-hover",
  secondary:
    "border-border-default bg-bg-surface text-text-primary hover:border-border-strong hover:bg-bg-hover",
  tertiary: "bg-transparent text-text-primary hover:bg-bg-selected",
  destructive: "bg-action-destructive text-text-on-action hover:bg-action-destructive-pressed",
};

const SIZES: Record<ButtonSize, string> = {
  sm: "h-9 px-3.5 text-label",
  md: "h-10 px-4 text-label",
  xl: "h-12 px-5 text-body font-[600]",
};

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
    <button
      type={type}
      className={cn(
        "m-0 box-border inline-flex cursor-pointer select-none items-center justify-center gap-2 whitespace-nowrap rounded-full border border-transparent font-sans outline-none",
        "transition-[background-color,border-color,scale] duration-150 active:scale-[0.97] motion-reduce:transition-none motion-reduce:active:scale-100",
        "focus-visible:ring-4 focus-visible:ring-focus-ring disabled:pointer-events-none disabled:opacity-50",
        VARIANTS[variant],
        SIZES[size],
        className,
      )}
      {...props}
    >
      {icon ? <Icon name={icon} size={size === "sm" ? 16 : 20} /> : null}
      {children}
    </button>
  );
}
