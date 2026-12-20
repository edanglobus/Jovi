// Save below the parts cost (B267): the API refuses with 409 `parts_above_amount_not_confirmed`
// (B78), the drawer asks "Are you sure?" and Save anyway resends with the flag. Words only here.
import { type Cents, formatMoney } from "@jovi/shared";
import { t } from "../../i18n";

/** "Parts $60.00, new amount $50.00.": the preview's parts and the cents that were sent. */
export const partsConfirmText = (partsCents: number, amountCents: number): string =>
  t("jobs.correct.partsNumbers", {
    parts: formatMoney(partsCents as Cents),
    amount: formatMoney(amountCents as Cents),
  });

/** The save's refusal that opens the popup instead of an error line. */
export const needsPartsConfirm = (code: string | null): boolean =>
  code === "parts_above_amount_not_confirmed";
