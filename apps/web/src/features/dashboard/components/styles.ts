// Card look of the dashboard (design web 01): white card, thin border, round corners.
import type { CSSProperties } from "react";

export const card: CSSProperties = {
  display: "flex",
  flexDirection: "column",
  gap: "var(--space-xs)",
  padding: "var(--space-lg)",
  borderRadius: "var(--radius-md)",
  border: "1px solid var(--color-separator)",
  background: "var(--color-surface)",
};
