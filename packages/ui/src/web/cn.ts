// shadcn's class joiner. tailwind-merge is told our v4 text and radius names (@jovi/tokens),
// else it reads `text-body` as a color and drops it next to `text-text-primary`.
import { radiusTokens, textTokens } from "@jovi/tokens";
import { type ClassValue, clsx } from "clsx";
import { extendTailwindMerge } from "tailwind-merge";

/** The CSS name theme.css gives a token key: bodySmall -> body-small, heading1 -> heading-1. */
function cssName(key: string): string {
  return key.replace(/([a-z])([A-Z0-9])/g, "$1-$2").toLowerCase();
}

const merge = extendTailwindMerge({
  extend: {
    theme: {
      text: Object.keys(textTokens).map(cssName),
      radius: Object.keys(radiusTokens).map(cssName),
    },
  },
});

/** Joins class names; a later class wins over an earlier one of the same kind. */
export function cn(...inputs: ClassValue[]): string {
  return merge(clsx(inputs));
}
