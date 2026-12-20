// Money typed by the owner, moved down from the New job price (B156) for the job drawer's
// correction (B240). The range words moved down from the New job price for the job drawer (B310).
import { type Cents, formatMoney, toCents } from "@jovi/shared";
import { t } from "../../i18n";

/** "$1,250.50" -> 125050 cents; blank -> null; not money (or over 2 decimals) -> undefined. */
export function centsOfText(text: string): number | null | undefined {
  const compact = text.replace(/[$,\s]/g, "");
  if (compact === "") return null;
  if (!/^\d+(\.\d{1,2})?$/.test(compact)) return undefined;
  return toCents(Number(compact));
}

/** "$95.50 to $185": whole dollars when no cents; the New job box and the job drawer's Price row. */
export const priceRangeText = (minCents: number, maxCents: number): string => {
  const money = (cents: number) =>
    formatMoney(cents as Cents, "en-US", "USD", { trimZeroCents: true });
  return t("ui.priceRange", { min: money(minCents), max: money(maxCents) });
};
