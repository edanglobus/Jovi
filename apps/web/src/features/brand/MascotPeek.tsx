import { MASCOT_PEEK } from "@jovi/shared";
import { PeekOver } from "@jovi/ui/web";
import type { ReactNode } from "react";
import { pictures } from "./Mascot";

/** The mascot looking over the top edge of the card inside: the one that needs a look now. */
export function MascotPeek({ children }: { children: ReactNode }) {
  return (
    <PeekOver src={pictures.peek} size={300} {...MASCOT_PEEK}>
      {children}
    </PeekOver>
  );
}
