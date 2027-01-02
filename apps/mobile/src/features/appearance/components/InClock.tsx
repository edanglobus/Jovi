import { Fragment, type ReactNode } from "react";
import { useClockChoice } from "../appearance-store";

/**
 * For pages that stay open under Appearance (the tabs): drawn again in the clock just picked. They lose
 * their scroll and filters, once; a job being typed is its own page and its draft is kept.
 */
export const InClock = ({ children }: { children: ReactNode }) => (
  <Fragment key={useClockChoice()}>{children}</Fragment>
);
