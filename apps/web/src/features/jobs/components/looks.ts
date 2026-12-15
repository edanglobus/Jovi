// Shared looks of the jobs page (design web 03). Tokens only; sizes that are not tokens are named.
import type { CSSProperties } from "react";
import { text } from "../../ui";

/** The search box's width (design 03). */
export const SEARCH_WIDTH = 320;
/** Widest a name or address cell grows before it is cut with "…" (03 Long content). */
export const CELL_MAX_WIDTH = 260;

/** A quick view, filter chip or filter choice; `on` when picked. */
export const chip = (on: boolean): CSSProperties => ({
  ...text("subhead"),
  display: "inline-flex",
  alignItems: "center",
  gap: "var(--space-xs)",
  padding: "var(--space-sm) var(--space-md)",
  borderRadius: "var(--radius-full)",
  border: `1px solid ${on ? "var(--color-accent)" : "var(--color-separator)"}`,
  background: on ? "var(--color-accent-soft)" : "var(--color-surface)",
  color: on ? "var(--color-accent)" : "var(--color-ink)",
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

/** One line cut with "…" when too long. */
export const oneLine: CSSProperties = {
  display: "block",
  maxInlineSize: CELL_MAX_WIDTH,
  overflow: "hidden",
  textOverflow: "ellipsis",
  whiteSpace: "nowrap",
};

/** Second line under a cell's main words. */
export const muted: CSSProperties = {
  ...text("footnote"),
  margin: 0,
  color: "var(--color-ink-muted)",
};

/** The card that holds the count, table and paging footer. */
export const card: CSSProperties = {
  display: "flex",
  flexDirection: "column",
  borderRadius: "var(--radius-lg)",
  border: "1px solid var(--color-separator)",
  background: "var(--color-surface)",
  overflow: "hidden",
};
