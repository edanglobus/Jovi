// Close the job in the side panel (B321): when it shows, the form, the split and each answer in
// words. The split is the API's; the rules both apps share are in @jovi/shared `close-job`.
// Spec: agent-os/specs/2026-12-23-0016-web-close-job
import {
  type Cents,
  type ClosePreview,
  type DoneClose,
  formatMoney,
  type JobStatus,
  type MethodPick,
  type MoneyParty,
  needsPartsConfirm,
  type PartDraft,
  type PaymentMethod,
  partsTotals,
  pickMethod,
} from "@jovi/shared";
import type { DrawerLine } from "@jovi/ui/web";
import { t } from "../../i18n";
import { correctionCents, isNetworkFailure } from "../ui";

/** The one place that says from which status a job closes; the API takes only `arrived`. `canClose`
 * is for display: the API checks each call. */
export const closeShown = (status: JobStatus, canClose: boolean): boolean =>
  canClose && status === "arrived";

const money = (cents: number) => formatMoney(cents as Cents);

/** A part being typed, before it is added. */
export interface TypedPart {
  name: string;
  price: string;
  paidBy: MoneyParty;
  /** Add was pressed: say what is missing. */
  tried: boolean;
}

export const EMPTY_PART: TypedPart = { name: "", price: "", paidBy: "business", tried: false };

export interface CloseDraft extends MethodPick {
  amount: string;
  /** Other is open and shows Check and Venmo. */
  other: boolean;
  parts: PartDraft[];
  partsOpen: boolean;
  part: TypedPart | null;
}

/** The form starts at the quote; how they paid is never guessed. */
export const startClose = (quotedPriceCents: number | null): CloseDraft => ({
  amount: quotedPriceCents === null ? "" : (quotedPriceCents / 100).toFixed(2),
  other: false,
  paymentMethod: null,
  paidTo: "tech",
  paidToByHand: false,
  parts: [],
  partsOpen: false,
  part: null,
});

type How = "cash" | "card" | "zelle" | "other";

export const howOptions = () =>
  (["cash", "card", "zelle", "other"] as const).map((value) => ({
    value,
    label: t(value === "other" ? "jobs.cancel.other" : `jobs.payment.${value}`),
  }));

export const otherOptions = () =>
  (["check", "venmo"] as const).map((value) => ({ value, label: t(`jobs.payment.${value}`) }));

export const howOf = ({ other, paymentMethod }: CloseDraft): How | null =>
  other ? "other" : (paymentMethod as Exclude<How, "other"> | null);

/** Other clears the method until Check or Venmo is picked. */
export const pickHow = (draft: CloseDraft, how: How): CloseDraft =>
  how === "other"
    ? { ...draft, other: true, paymentMethod: null }
    : { ...pickMethod(draft, how), other: false };

export const pickOther = (draft: CloseDraft, method: PaymentMethod): CloseDraft =>
  pickMethod(draft, method);

export const amountInvalid = ({ amount }: CloseDraft): boolean =>
  amount.trim() !== "" && correctionCents(amount) === null;

export const isQuote = ({ amount }: CloseDraft, quotedPriceCents: number | null): boolean =>
  quotedPriceCents !== null && correctionCents(amount) === quotedPriceCents;

/** What the form would close with; null while the amount or the method is missing. */
export function closeOf(businessId: string, draft: CloseDraft): DoneClose | null {
  const amountCents = correctionCents(draft.amount);
  const { parts, paymentMethod, paidTo } = draft;
  if (amountCents === null || paymentMethod === null) return null;
  return { businessId, amountCents, parts, paymentMethod, paidTo };
}

/** The price for one in cents; null when it is not a price a part can have. */
export const partPriceCents = (part: TypedPart): number | null =>
  correctionCents(part.price) || null;

/** Typed but never added: it must not be lost in a close. */
export const partWaits = ({ part }: CloseDraft): boolean =>
  part !== null && (part.name.trim() !== "" || part.price.trim() !== "");

/** What Close job does: the typed part first, then the parts question, then the send. */
export function nextStep(
  draft: CloseDraft,
  close: DoneClose,
  confirmed: boolean,
): "part_waits" | "confirm" | "send" {
  if (partWaits(draft)) return "part_waits";
  return !confirmed && needsPartsConfirm(close.amountCents, close.parts) ? "confirm" : "send";
}

export function partsRow(parts: PartDraft[], techName: string): { title: string; line: string } {
  const { lines, totalCents, businessPaidCents } = partsTotals(parts);
  const onlyTech = lines > 0 && businessPaidCents === 0;
  return {
    title: onlyTech ? t("jobs.close.partsTheyPaid", { name: techName }) : t("jobs.close.parts"),
    line:
      lines === 0
        ? t("jobs.close.optional")
        : t("jobs.close.partsCount", { count: lines, cost: money(totalCents) }),
  };
}

export const partEach = (part: PartDraft, payer: string): string =>
  t("jobs.close.partLine", { price: money(part.eachCents), name: payer });

/** "Close job · $130.00": the amount is on the button, so a quote is never sent without a look. */
export function sendLabel(draft: CloseDraft): string {
  const cents = correctionCents(draft.amount);
  return cents === null
    ? t("jobs.close.send")
    : t("jobs.close.sendAmount", { amount: money(cents) });
}

/** The split as the API sent it, no sums here. */
export function splitWords(
  preview: ClosePreview,
  name: string,
): { lines: DrawerLine[]; note: string } {
  const { techShareCents, businessShareCents, partsCents, techPartsCents } = preview;
  const techHasIt = preview.paidTo === "tech";
  // The business's share holds the parts it paid, so it is more than what the business keeps.
  const yoursLabel =
    partsCents > techPartsCents ? "jobs.close.shareWithParts" : "jobs.money.youKeep";
  const cut = { name, percent: preview.techPercent, cut: money(preview.techCutCents) };
  return {
    lines: [
      {
        key: "tech",
        label: t(techHasIt ? "jobs.money.keeps" : "jobs.money.youGive", { name }),
        value: money(techShareCents),
      },
      {
        key: "you",
        label: techHasIt ? t("jobs.money.givesYou", { name }) : t(yoursLabel),
        value: money(businessShareCents),
        // Green is money that comes to you: a loss stays dark.
        ...(businessShareCents >= 0 && { look: "positive" as const }),
      },
    ],
    note:
      techPartsCents > 0
        ? t("jobs.close.noteParts", { ...cut, parts: money(techPartsCents) })
        : t("jobs.close.note", cut),
  };
}

export interface CloseFailure {
  title: string;
  body: string;
  /** Try again can help. */
  retry: boolean;
}

const failure = (body: string, retry: boolean): CloseFailure => ({
  title: t("jobs.close.failed"),
  body,
  retry,
});

/** No answer, or the server broke after it may have saved: the job may be closed by now. */
export const mayHaveClosed = (code: string | null): boolean =>
  isNetworkFailure(code) || code === "internal_error";

/** Why the close failed, by error code (null: it never got an answer). */
export function closeFailure(code: string | null): CloseFailure {
  if (isNetworkFailure(code)) return failure(t("jobs.close.noAnswer"), true);
  if (code === "rate_limited") return failure(t("jobs.close.tooMany"), true);
  if (code === "permission_denied" || code === "forbidden") {
    return failure(t("jobs.close.refused"), false);
  }
  if (code === "validation_failed") return failure(t("jobs.close.badValues"), false);
  return failure(t("jobs.close.other"), true);
}

/** The photo goes first: when it fails, the job stays open. */
export function photoFailure(code: string | null): CloseFailure {
  const refused = code === "permission_denied" || code === "forbidden";
  return {
    title: t("jobs.close.photoFailed"),
    body: t(refused ? "jobs.close.photoRefused" : "jobs.close.photoFailedBody"),
    retry: !refused,
  };
}

/** The button does nothing until the typed part is added or cleared, and says so. */
export const partWaitsFailure = (): CloseFailure => ({
  title: t("jobs.close.partWaits"),
  body: t("jobs.close.partWaitsBody"),
  retry: false,
});

export type FailedStep = { step: "photo" | "close"; code: string | null };

/** A close that failed after its panel closed: names the job and why, for the page. */
export function lateCloseFailure(
  job: string,
  { step, code }: FailedStep,
): { title: string; reason: string } {
  const title = t("jobs.close.lateFailed", { job });
  if (code === "illegal_status_change" || code === "not_found") {
    return { title, reason: t("jobs.close.changed") };
  }
  if (step === "photo") return { title, reason: t("jobs.close.photoFailed") };
  if (isNetworkFailure(code)) return { title, reason: t("jobs.close.lateNoAnswer") };
  if (code === "parts_above_amount_not_confirmed") {
    return { title, reason: t("jobs.close.partsCostMore") };
  }
  const { retry, body } = closeFailure(code);
  return { title, reason: retry ? t("jobs.close.lateOther") : body };
}
