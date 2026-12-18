// Money typed by the owner, moved down from the New job price (B156) for the job drawer's
// correction (B240).
import { toCents } from "@jovi/shared";

/** "$1,250.50" -> 125050 cents; blank -> null; not money (or over 2 decimals) -> undefined. */
export function centsOfText(text: string): number | null | undefined {
  const compact = text.replace(/[$,\s]/g, "");
  if (compact === "") return null;
  if (!/^\d+(\.\d{1,2})?$/.test(compact)) return undefined;
  return toCents(Number(compact));
}
