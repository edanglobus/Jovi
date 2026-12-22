// The range words moved down from the New job price for the job drawer (B310).
import { type Cents, formatMoney } from "@jovi/shared";
import { t } from "../../i18n";

/** "$95.50 to $185": whole dollars when no cents; the New job box and the job drawer's Price row. */
export const priceRangeText = (minCents: number, maxCents: number): string => {
  const money = (cents: number) =>
    formatMoney(cents as Cents, "en-US", "USD", { trimZeroCents: true });
  return t("ui.priceRange", { min: money(minCents), max: money(maxCents) });
};
