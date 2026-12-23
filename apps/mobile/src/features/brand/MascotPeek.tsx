import { MASCOT_PEEK } from "@jovi/shared";
import { PeekOver } from "@jovi/ui";
import type { ReactNode } from "react";
import { pictures } from "./Mascot";

/** The mascot looking over the top edge of the card inside: the one that needs a look now. */
export function MascotPeek({ children }: { children: ReactNode }) {
  return (
    <PeekOver source={pictures.peek} size={280} {...MASCOT_PEEK}>
      {children}
    </PeekOver>
  );
}
