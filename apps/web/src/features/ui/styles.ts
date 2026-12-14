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
