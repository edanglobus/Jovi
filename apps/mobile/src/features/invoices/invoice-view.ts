// What the invoice page and card say (B563), without React. The web's words (its invoices.ts).
import {
  fixedBy,
  type HeldInvoice,
  type Invoice,
  type InvoiceAction,
  type InvoiceLook,
  invoiceLook,
  isInvoiceErased,
  type JobDetail,
  type PaymentMethod,
  paymentMethods,
  pdfSaysPaid,
  type SendWay,
} from "@jovi/shared";
import type { BadgeTone, IconName, ListRowProps } from "@jovi/ui";
import { t } from "../../i18n";
import { centsText, dayText, emailWaitsText } from "../priced";
import type { InvoiceCheck, InvoicePageView } from "./invoice-flow";

export const STATUS_TONES: Record<InvoiceLook, BadgeTone> = {
  draft: "neutral",
  sent: "warning",
  paid: "success",
  replaced: "neutral",
  canceled: "neutral",
};

const joined = (parts: (string | null | undefined)[]) => parts.filter(Boolean).join(" · ");
const wayText = (way: PaymentMethod) => t(`close.method.${way}`);

/** "Paid Dec 23, 2026 · Cash". */
function paidText({ paidAt, paymentMethod }: Invoice, timeZone: string): string | null {
  if (!paidAt) return null;
  const day = dayText(paidAt, timeZone);
  return paymentMethod
    ? t("invoices.paidWith", { day, way: wayText(paymentMethod) })
    : t("invoices.paidOn", { day });
}

/** Under the total: when and how it was paid, then when it was sent and to whom. A draft: who it goes to. */
export function headLine(
  { shown, newer }: InvoicePageView,
  email: string | null | undefined,
  timeZone: string,
): string {
  if (!shown) return "";
  const { status, version, billTo, sentAt, sentTo } = shown;
  const day = sentAt && dayText(sentAt, timeZone);
  const which = version > 1 || newer ? t("priced.version", { version }) : null;
  const sent =
    day && (sentTo ? t("invoices.sentTo", { day, email: sentTo }) : t("invoices.sentOn", { day }));
  const lines =
    status === "draft"
      ? [which, joined([billTo?.name, email]), billTo?.address]
      : [
          which,
          paidText(shown, timeZone),
          joined([sent, status === "sent" ? t("invoices.dueOnReceipt") : null]),
        ];
  if (isInvoiceErased(shown)) lines.push(t("invoices.erased"));
  return lines.filter(Boolean).join("\n");
}

type Known = { id: string; isError: boolean; line: string; body: string | null };

/** What the person must know first: a failed or waiting email, which version counts, what its PDF says. */
export function noticesOf({ held, shown, actions }: InvoicePageView, timeZone: string): Known[] {
  if (!shown) return [];
  const fixed = fixedBy(held, shown);
  const all: Known[] = [];
  for (const one of fixed ? [shown, fixed] : [shown]) {
    const say = (id: string, isError: boolean, line: string, body: string | null) =>
      all.push({
        id: `${id}-${one.version}`,
        isError,
        line: one === shown ? line : t("priced.ofVersion", { version: one.version, line }),
        body,
      });
    const { emailFailedAt, emailWaitsUntil } = one;
    if (emailFailedAt) say("failed", true, t("priced.emailFailed"), null);
    if (emailWaitsUntil) {
      say("waits", false, t("priced.emailWaits"), emailWaitsText(emailWaitsUntil, timeZone));
    }
  }
  if (fixed?.status === "sent") {
    const line = t("priced.stillStands", { version: fixed.version });
    all.push({ id: "stands", isError: false, line, body: null });
  }
  if (pdfSaysPaid(shown)) {
    const body = actions.includes("revise") ? t("invoices.pdfSaysPaidBody") : null;
    all.push({ id: "pdf", isError: false, line: t("invoices.pdfSaysPaid"), body });
  }
  return all;
}

type RowAction = Exclude<InvoiceAction, "save" | "send" | "pay">;
const ROWS: Record<RowAction, { icon: IconName; label: () => string }> = {
  pdf: { icon: "download", label: () => t("invoices.pdf") },
  resend: { icon: "message", label: () => t("invoices.resend") },
  revise: { icon: "plus", label: () => t("priced.revise") },
  undo: { icon: "undo", label: () => t("invoices.undo") },
};

/** The rows under the items, as drawn. The rest are buttons in the bar. */
export const actionRows = ({ actions }: InvoicePageView) =>
  actions
    .filter((action): action is RowAction => action in ROWS)
    .map((action) => ({ action, icon: ROWS[action].icon, title: ROWS[action].label() }));

/** The versions before and after the one that shows. */
export function otherVersions({ shown, newer }: InvoicePageView) {
  const previous = shown?.previousVersionId;
  const all = [
    ...(newer ? [{ id: newer.id, version: newer.version }] : []),
    ...(shown && previous ? [{ id: previous, version: shown.version - 1 }] : []),
  ];
  return all.map(({ id, version }) => ({ id, title: t("invoices.see", { version }) }));
}

export type CheckWords = Pick<InvoiceCheck, "kind"> & {
  invoice: { number: number; totalCents: number };
};

/** What a check asks, with the total it is about, and the ways to pick from (none for an undo). */
export function checkWords({ kind, invoice }: CheckWords) {
  const names = { number: invoice.number, total: centsText(invoice.totalCents) };
  const paid = paymentMethods.map((value) => ({ value, label: wayText(value) }));
  const notYet = { value: "not_paid", label: t("invoices.notPaidYet") } as const;
  const ways: { value: SendWay; label: string }[] = kind === "send" ? [notYet, ...paid] : paid;
  return {
    title: t(`invoices.check.${kind}`, names),
    body: t(`invoices.check.${kind}Body`),
    ways: kind === "undo" ? null : ways,
  };
}

/** The job as the card is given it. */
export type CardJob = Pick<JobDetail, "id" | "status" | "customer">;
type CardRow = Pick<ListRowProps, "title" | "line" | "tone" | "value" | "amount">;

/** The one row of the card on a job that has an invoice. */
export function cardRow(held: HeldInvoice, current: Invoice): CardRow {
  const fixed = fixedBy(held, current);
  const hasFailed = current.emailFailedAt ?? fixed?.emailFailedAt;
  const isWaiting = current.emailWaitsUntil ?? fixed?.emailWaitsUntil;
  return {
    title: t("invoices.numbered", { number: current.number }),
    value: t(`invoices.status.${invoiceLook(current)}`),
    amount: centsText(current.totalCents),
    ...(isWaiting && { line: t("priced.emailWaits"), tone: "warning" }),
    ...(hasFailed && { line: t("priced.emailFailed"), tone: "error" }),
  };
}
