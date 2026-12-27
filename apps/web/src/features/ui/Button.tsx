import type { CSSProperties, ReactNode } from "react";
import { text } from "./styles";

// design/components/07-buttons.png: Accent (the blue main button) and Ghost (outlined). Danger (soft red) is
// the design's turn off button (Team member drawer, B245).
export type ButtonVariant = "accent" | "ghost" | "danger";

const LOOK: Record<ButtonVariant, { border: string; background: string; color: string }> = {
  accent: {
    border: "var(--color-action-primary)",
    background: "var(--color-action-primary)",
    color: "var(--color-text-on-action)",
  },
  ghost: {
    border: "var(--color-separator)",
    background: "var(--color-surface)",
    color: "var(--color-ink)",
  },
  danger: {
    border: "var(--color-danger-soft)",
    background: "var(--color-danger-soft)",
    color: "var(--color-danger)",
  },
};

export const buttonStyle = (variant: ButtonVariant): CSSProperties => ({
  ...text("headline"),
  display: "inline-flex",
  alignItems: "center",
  gap: "var(--space-sm)",
  padding: "var(--space-sm) var(--space-lg)",
  borderRadius: "var(--radius-sm)",
  border: `1px solid ${LOOK[variant].border}`,
  background: LOOK[variant].background,
  color: LOOK[variant].color,
  cursor: "pointer",
  textDecoration: "none",
  whiteSpace: "nowrap",
});

/** Off (`disabled`) ignores presses: the main button is gray, as v4's, the others are faded. */
export const offStyle = (variant: ButtonVariant): CSSProperties =>
  variant === "accent"
    ? {
        background: "var(--color-border-default)",
        borderColor: "var(--color-border-default)",
        color: "var(--color-text-tertiary)",
        cursor: "default",
      }
    : { opacity: 0.5, cursor: "default" };

export function Button({
  children,
  onPress,
  variant = "accent",
  disabled = false,
}: {
  children: ReactNode;
  onPress: () => void;
  variant?: ButtonVariant;
  disabled?: boolean;
}) {
  return (
    <button
      type="button"
      onClick={onPress}
      disabled={disabled}
      style={{ ...buttonStyle(variant), ...(disabled && offStyle(variant)) }}
    >
      {children}
    </button>
  );
}

/** A button's words and what it does, for components that take one action. */
export type Action = { label: string; onPress: () => void; disabled?: boolean };
