// Looks of the New job drawer (design web new-job). Tokens only. `chip` matches the jobs page's
// chip; move both down to features/ui once PR 350 (which changes ui/index.ts) has landed.
import type { CSSProperties } from "react";
import { text } from "../../ui";

/** A job type, lead source, when or who chip; `on` when picked. */
export const chip = (on: boolean): CSSProperties => ({
  ...text("subhead"),
  display: "inline-flex",
  alignItems: "center",
  padding: "var(--space-sm) var(--space-md)",
  borderRadius: "var(--radius-full)",
  border: `1px solid ${on ? "var(--color-accent)" : "var(--color-separator)"}`,
  background: on ? "var(--color-accent-soft)" : "var(--color-surface)",
  color: on ? "var(--color-accent)" : "var(--color-ink)",
  cursor: "pointer",
  whiteSpace: "nowrap",
});

export const chipRow: CSSProperties = {
  display: "flex",
  flexWrap: "wrap",
  alignItems: "center",
  gap: "var(--space-sm)",
};

export const inputStyle = (bad: boolean): CSSProperties => ({
  ...text("body"),
  boxSizing: "border-box",
  inlineSize: "100%",
  padding: "var(--space-md)",
  borderRadius: "var(--radius-sm)",
  border: `1px solid ${bad ? "var(--color-danger)" : "var(--color-separator)"}`,
  background: "var(--color-surface)",
  color: "var(--color-ink)",
});

export const labelText: CSSProperties = { ...text("subhead"), color: "var(--color-ink-muted)" };

export const sectionTitle: CSSProperties = {
  ...text("headline"),
  padding: 0,
  marginBlockEnd: "var(--space-sm)",
  color: "var(--color-ink)",
};

export const note: CSSProperties = {
  ...text("footnote"),
  margin: 0,
  color: "var(--color-ink-muted)",
};

export const problem: CSSProperties = { ...note, color: "var(--color-danger)" };

/** Two fields side by side (design: "two columns where it fits"). */
export const twoColumns: CSSProperties = {
  display: "grid",
  gridTemplateColumns: "1fr 1fr",
  gap: "var(--space-md)",
};

export const fieldset: CSSProperties = { border: "none", margin: 0, padding: 0, minInlineSize: 0 };
