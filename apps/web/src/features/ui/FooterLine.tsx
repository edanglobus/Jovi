// A line over the buttons of a panel's footer, in sight wherever the form is scrolled.
import { FormNote } from "@jovi/ui/web";
import type { ReactNode } from "react";

export const FooterLine = ({ children }: { children: ReactNode }) => (
  <div style={{ flexBasis: "100%" }}>{children}</div>
);

/** What the main button under it still waits for ("Add how they paid"). */
export const OffReason = ({ children }: { children: ReactNode }) => (
  <div role="status" style={{ flexBasis: "100%", textAlign: "end" }}>
    <FormNote>{children}</FormNote>
  </div>
);
