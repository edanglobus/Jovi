// The words of closing a job in the new look (B903, design/v4/servlex-look 9-tech): "How did Lucy pay
// $160?" with what you keep, and the blue page after it. The numbers are the API's, never the app's own.
import {
  type Cents,
  type ClosedWords,
  closeAskLine,
  closeAskTitle,
  formatMoney,
  hasNoSplit,
  type JobClose,
  type PaymentMethod,
  type PreviewView,
  closedWords as sharedWords,
} from "@jovi/shared";
import { t } from "../../i18n";
import { type CloseBody, type CloseForm, customerPays } from "./close-form";
import { savedOwed } from "./close-outbox";
import { previewOf } from "./close-send";
import { notPaidWords, owedOf, whoseJob } from "./not-paid";

export const askTitle = (customerName: string | null, form: CloseForm): string =>
  closeAskTitle(customerName, customerPays(form), t);

/** Under the question. It never blocks closing. */
export function askLine(view: PreviewView): string | undefined {
  switch (view.kind) {
    case "ready":
      return closeAskLine(view.preview, t);
    case "loading":
      return t("close.preview.loading");
    case "offline":
      return t("close.preview.offline");
    case "failed":
      return t("close.preview.failed");
    case "changed":
    case "waiting":
      return undefined;
  }
}

export type EndWords = ClosedWords & { rows?: { label: string; value: string }[] };

/**
 * Money the tech holds, and how much of it is the business's (B957, picture 32): said in two lines of a card in place
 * of "You give the business $112". Null: the money is not with them, or all of it is theirs.
 */
function cashRows(
  { amountCents, taxCents, paidTo, balanceChangeCents }: NonNullable<JobClose["money"]>,
  method: PaymentMethod | null,
  businessName: string | null,
) {
  if (paidTo !== "tech" || balanceChangeCents >= 0) return null;
  const money = (cents: number) => formatMoney(cents as Cents);
  return [
    {
      label: t(method === "cash" ? "close.end.cashWithYou" : "close.end.withYou"),
      value: money(amountCents + (taxCents ?? 0)),
    },
    {
      label: businessName
        ? t("close.end.forBusiness", { name: businessName })
        : t("close.end.forTheBusiness"),
      value: money(-balanceChangeCents),
    },
  ];
}

/** Null: the customer canceled, which has its own page. */
export function closedWords(
  close: JobClose,
  hasShare: boolean,
  {
    method = null,
    businessName = null,
  }: { method?: PaymentMethod | null; businessName?: string | null } = {},
): EndWords | null {
  if (close.money) {
    const words = sharedWords(close.money, t);
    const rows =
      hasNoSplit(close.money) || close.money.techShareCents <= 0
        ? null
        : cashRows(close.money, method, businessName);
    return rows ? { ...words, notes: [], rows } : words;
  }
  const owed = owedOf(close);
  return owed === undefined ? null : notPaidWords(owed, whoseJob(null, hasShare));
}

/** Closed with no signal: what they keep, when the API said it before the signal went. Refused: nothing is theirs yet. */
export function savedWords(
  body: Exclude<CloseBody, { result: "customer_canceled" }>,
  view: PreviewView,
  { hasShare, state }: { hasShare: boolean; state: "waiting" | "sent" | "refused" },
): EndWords {
  const now = t(`close.savedNow.${state}`);
  if (state === "refused") return { title: t("close.end.notClosed"), line: now, notes: [] };
  if (body.result === "not_paid") {
    const words = notPaidWords(
      savedOwed(body),
      whoseJob(null, hasShare),
      state === "waiting"
        ? { title: t("close.savedDone"), toGet: t("close.notPaid.toGetSaved") }
        : undefined,
    );
    return { ...words, notes: [...words.notes, now] };
  }
  const preview = previewOf(body, view);
  if (!preview) {
    const later = hasShare ? [t("close.savedSplitLater")] : [];
    return { title: t("close.savedDone"), line: now, notes: later };
  }
  const { notes, ...words } =
    state === "waiting"
      ? sharedWords(preview, t, {
          title: t("close.savedDone"),
          yours: t("close.end.yoursSaved"),
          cameIn: t("close.end.cameInSaved"),
        })
      : sharedWords(preview, t);
  // It was asked before they said who has the money: then nobody can say who gives whom.
  const isSamePayer = hasNoSplit(preview) || preview.paidTo === body.paidTo;
  return { ...words, notes: [...(isSamePayer ? notes : []), now] };
}
