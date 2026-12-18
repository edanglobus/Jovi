// The job drawer's card look (design: soft panel, headline title), shared by its cards.
import type { CSSProperties } from "react";
import { text } from "../../ui";

export const card: CSSProperties = {
  display: "flex",
  flexDirection: "column",
  gap: "var(--space-sm)",
  padding: "var(--space-lg)",
  borderRadius: "var(--radius-lg)",
  background: "var(--color-soft)",
};
export const cardTitle: CSSProperties = {
  ...text("headline"),
  margin: 0,
  color: "var(--color-ink)",
};
export const line: CSSProperties = { margin: 0 };
/** A label on the start side, its value on the end side. */
export const pairLine: CSSProperties = {
  ...line,
  display: "flex",
  justifyContent: "space-between",
  gap: "var(--space-md)",
  ...text("body"),
};
