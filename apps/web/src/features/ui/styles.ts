// Shared style pieces of the web components. Colors and sizes only from tokens.css variables.
import type { CSSProperties } from "react";

export type TextStyle =
  | "title1"
  | "title2"
  | "headline"
  | "body"
  | "callout"
  | "subhead"
  | "footnote"
  | "caption";

/** Font of one type style from the tokens (`text("headline")`). */
export const text = (style: TextStyle): CSSProperties => ({
  fontFamily: "var(--font-family)",
  fontSize: `var(--text-${style}-font-size)`,
  fontWeight: `var(--text-${style}-font-weight)`,
});

/** Round or square tile that holds an icon (EmptyState, ErrorState). */
export const iconTile = (background: string, color: string): CSSProperties => ({
  display: "flex",
  alignItems: "center",
  justifyContent: "center",
  inlineSize: 56,
  blockSize: 56,
  borderRadius: "var(--radius-full)",
  background,
  color,
});

/** Widest a table cell grows before it is cut with "…" (Long content frames). */
export const CELL_MAX_WIDTH = 260;

/** One line cut with "…" when too long; put the full text in `title`. */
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

/** The card that holds a table's count, rows and paging footer. */
export const tableCard: CSSProperties = {
  display: "flex",
  flexDirection: "column",
  borderRadius: "var(--radius-lg)",
  border: "1px solid var(--color-separator)",
  background: "var(--color-surface)",
  overflow: "hidden",
};

/** A card in a drawer (design: soft panel, headline title). */
export const drawerCard: CSSProperties = {
  display: "flex",
  flexDirection: "column",
  gap: "var(--space-sm)",
  padding: "var(--space-lg)",
  borderRadius: "var(--radius-lg)",
  background: "var(--color-soft)",
};
export const drawerCardTitle: CSSProperties = {
  ...text("headline"),
  margin: 0,
  color: "var(--color-ink)",
};

/** Card look of owner pages (design web 01): white card, thin border, round corners. */
export const cardStyle: CSSProperties = {
  display: "flex",
  flexDirection: "column",
  gap: "var(--space-xs)",
  padding: "var(--space-lg)",
  borderRadius: "var(--radius-md)",
  border: "1px solid var(--color-separator)",
  background: "var(--color-surface)",
};
