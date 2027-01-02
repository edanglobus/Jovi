import { Fragment, type ReactNode } from "react";
import { useClockChoice } from "../appearance-store";

/** For pages that stay open under Appearance (the tabs): drawn again in the clock just picked. */
export const InClock = ({ children }: { children: ReactNode }) => (
  <Fragment key={useClockChoice()}>{children}</Fragment>
);
