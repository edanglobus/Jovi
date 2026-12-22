// The job drawer's card look (design: soft panel, headline title), shared by its cards.
import type { CSSProperties } from "react";
import { text } from "../../ui";

// Moved down for the Estimate card, which another feature owns (B334).
export { drawerCard as card, drawerCardTitle as cardTitle } from "../../ui";

export const line: CSSProperties = { margin: 0 };
/** A label on the start side, its value on the end side. */
export const pairLine: CSSProperties = {
  ...line,
  display: "flex",
  justifyContent: "space-between",
  gap: "var(--space-md)",
  ...text("body"),
};
