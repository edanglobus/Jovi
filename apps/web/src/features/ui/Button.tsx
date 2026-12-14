import type { CSSProperties, ReactNode } from "react";
import { text } from "./styles";

// design/components/07-buttons.png: Accent (filled) and Ghost (outlined).
export type ButtonVariant = "accent" | "ghost";

export const buttonStyle = (variant: ButtonVariant): CSSProperties => ({
  ...text("headline"),
  display: "inline-flex",
  alignItems: "center",
  gap: "var(--space-sm)",
  padding: "var(--space-sm) var(--space-lg)",
  borderRadius: "var(--radius-sm)",
  border:
    variant === "accent" ? "1px solid var(--color-accent)" : "1px solid var(--color-separator)",
  background: variant === "accent" ? "var(--color-accent)" : "var(--color-surface)",
  color: variant === "accent" ? "var(--color-surface)" : "var(--color-ink)",
  cursor: "pointer",
  textDecoration: "none",
  whiteSpace: "nowrap",
});

export function Button({
  children,
  onPress,
  variant = "accent",
}: {
  children: ReactNode;
  onPress: () => void;
  variant?: ButtonVariant;
}) {
  return (
    <button type="button" onClick={onPress} style={buttonStyle(variant)}>
      {children}
    </button>
  );
}

/** A button's words and what it does, for components that take one action. */
export type Action = { label: string; onPress: () => void };
