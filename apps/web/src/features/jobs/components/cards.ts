// The card look of the job panel's forms: the correction and the tech share change.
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
