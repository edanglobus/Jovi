// Looks of the New job drawer (design 212:10536). Tokens only. `chip` matches the jobs page's
// chip; move both down to features/ui when a third page needs them.
import type { CSSProperties } from "react";
import { cardStyle, text } from "../../ui";

/** A When chip; `on` when picked. */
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

export const card: CSSProperties = { ...cardStyle, gap: "var(--space-md)" };

export const cardTitle: CSSProperties = {
  ...text("headline"),
  margin: 0,
  color: "var(--color-ink)",
};

/** A Who gets it row: a radio and its words, the picked one in the accent color. */
export const choiceRow = (on: boolean): CSSProperties => ({
  ...text("body"),
  display: "flex",
  alignItems: "center",
  gap: "var(--space-md)",
  padding: "var(--space-md)",
  borderRadius: "var(--radius-md)",
  border: `1px solid ${on ? "var(--color-accent)" : "var(--color-separator)"}`,
  background: on ? "var(--color-accent-soft)" : "var(--color-surface)",
  color: "var(--color-ink)",
  cursor: "pointer",
});
