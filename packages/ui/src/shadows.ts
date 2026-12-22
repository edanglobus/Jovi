// The web's button and card shadows (`web/layer.ts`) for `style`: a shadow class with a mixed color
// makes broken text on the phone (B350). Ink plus its alpha in hex.
import { tokens } from "@jovi/tokens";

const ink = tokens.color.semantic.text.primary;

/** Under a primary Button: ink at 8%. */
export const RAISED_SHADOW = { boxShadow: `0px 1px 2px ${ink}14` };

/** Fainter, under a white card or a secondary Button: ink at 5%. */
export const LINE_SHADOW = { boxShadow: `0px 1px 2px ${ink}0D` };

/** Under a sheet that floats over the page: ink at 20%, wide. */
export const FLOAT_SHADOW = { boxShadow: `0px 12px 32px -8px ${ink}33` };
