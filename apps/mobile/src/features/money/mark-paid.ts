// Mark paid from the jobs to settle (B670), in the web's words. A sheet of its own until the phone's
// invoice page (B563) has one to share.
import { type Cents, formatMoney, isGoneCode } from "@jovi/shared";
import { type TextKey, t } from "../../i18n";

export type InvoiceToPay = { id: string; number: number; totalCents: number };

export const markPaidWords = ({ number, totalCents }: InvoiceToPay) => ({
  title: t("money.markPaid.title", { number, total: formatMoney(totalCents as Cents) }),
  body: t("money.markPaid.body"),
});

const REFUSALS: Record<string, TextKey> = {
  invoice_paid: "money.markPaid.already",
  invoice_replaced: "money.markPaid.replaced",
  invoice_draft: "money.markPaid.gone",
  not_found: "money.markPaid.gone",
};

/** What the open sheet says when trying again may work. No answer: it may be paid already. */
export const payFailure = (code: string | null): string =>
  t(code === null || code === "service_unavailable" ? "common.noAnswer" : "money.markPaid.failed");

/** Why it can't be marked paid; null when trying again may work. */
export function payRefusal(code: string | null): string | null {
  if (code === null) return null;
  const key = REFUSALS[code] ?? (isGoneCode(code) ? "money.markPaid.noAccess" : undefined);
  return key ? t(key) : null;
}
