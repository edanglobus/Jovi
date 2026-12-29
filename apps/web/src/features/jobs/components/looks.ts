// Shared looks of the jobs page (design web 03). Tokens only; sizes that are not tokens are named.
import type { CSSProperties } from "react";
import { text } from "../../ui";

/** A filter choice in the Filter jobs drawer; `on` when picked. */
export const chip = (on: boolean): CSSProperties => ({
  ...text("subhead"),
  display: "inline-flex",
  alignItems: "center",
  gap: "var(--space-xs)",
  padding: "var(--space-sm) var(--space-md)",
  borderRadius: "var(--radius-full)",
  border: `1px solid ${on ? "var(--chip-line, var(--color-accent))" : "var(--chip-line, var(--color-separator))"}`,
  background: on
    ? "var(--chip-on-fill, var(--color-accent-soft))"
    : "var(--chip-fill, var(--color-surface))",
  color: on ? "var(--chip-on-text, var(--color-accent))" : "var(--color-ink)",
  cursor: "pointer",
  whiteSpace: "nowrap",
});

/** A row of chips that wraps. */
export const chipRow: CSSProperties = {
  display: "flex",
  flexWrap: "wrap",
  alignItems: "center",
  gap: "var(--space-sm)",
};
