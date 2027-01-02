import { createContext } from "react";

/** A `PlainInput` tells the form it stands in that it was pressed, so the form can bring it in sight. */
export const FieldFocus = createContext<(() => void) | null>(null);
