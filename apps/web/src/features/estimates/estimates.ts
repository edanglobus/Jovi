// What the estimate page and card say and show, without React (B334).
import {
  type Cents,
  checkEstimateForm,
  DEFAULT_LOCALE,
  ESTIMATE_NUMBER_PREFIX,
  type Estimate,
  type EstimateForm,
  type EstimateFormBody,
  type EstimateFormField,
  type EstimateFormProblem,
  type EstimateStatus,
  estimateForm,
  estimateFormChanged,
  estimateLimits,
  formatDate,
  formatMoney,
  taxPercentText,
} from "@jovi/shared";
import type { BadgeTone } from "@jovi/ui/web";
import { type TextKey, t } from "../../i18n";

/** The job's estimate as read: `previous` is the version a draft fixes. Both null: none yet. */
export type HeldEstimate = { newest: Estimate | null; previous: Estimate | null };

/** The version that counts: an approved one wins over a draft made to fix it. */
export const countingEstimate = ({ newest, previous }: HeldEstimate): Estimate | null =>
  previous?.status === "approved" ? previous : newest;

/** What is wrong with its last email (B532); a failed one wins. Only a sent one can be emailed again. */
export function emailMark(estimate: Estimate | null): "failed" | "changed" | null {
  if (estimate?.status !== "sent") return null;
  if (estimate.emailFailedAt !== null) return "failed";
  return estimate.emailChanged ? "changed" : null;
}

/** The version whose email needs a resend: the one shown, or the one before a draft. */
export const markedEstimate = (held: HeldEstimate): Estimate | null =>
  [countingEstimate(held), held.previous].find((one) => one && emailMark(one)) ?? null;

/** An answer in the place of the version it is; the other one stays. */
export const withVersion = (
  { newest, previous }: HeldEstimate,
  answer: Estimate,
): HeldEstimate => ({
  newest: newest?.id === answer.id ? answer : newest,
  previous: previous?.id === answer.id ? answer : previous,
});

export const estimateHref = (jobId: string): string =>
  `/jobs/${encodeURIComponent(jobId)}/estimate`;

/** "E-1007". */
export const numberText = (estimate: Estimate): string =>
  `${ESTIMATE_NUMBER_PREFIX}${estimate.number}`;

export const moneyText = (cents: number): string => formatMoney(cents as Cents);

/** "Dec 22, 2026" by the business's day. */
export const dayText = (at: string, timeZone: string): string =>
  formatDate(at, { locale: DEFAULT_LOCALE, timeZone, show: "date" });

export const STATUS_TONES: Record<EstimateStatus, BadgeTone> = {
  draft: "neutral",
  sent: "info",
  approved: "success",
  declined: "error",
  expired: "warning",
  replaced: "neutral",
};

/** Another save landed since `seen` was read. */
export const hasMoved = (now: Estimate | null, seen: Estimate | null): boolean =>
  now?.id !== seen?.id || now?.updatedAt !== seen?.updatedAt;

/** The saved draft already holds what a save would send: that save landed, its answer got lost. */
export function holdsBody(estimate: Estimate | null, body: EstimateFormBody): boolean {
  const saved = checkEstimateForm(estimateForm(estimate));
  return (
    estimate?.status === "draft" && saved.ok && JSON.stringify(saved.body) === JSON.stringify(body)
  );
}

/** The saved amounts no longer fit what is typed: an item or the tax changed. */
export function amountsChanged(form: EstimateForm, base: Estimate | null): boolean {
  const { validDays, note } = estimateForm(base);
  return estimateFormChanged({ ...form, validDays, note }, base);
}

/** The API's totals, or "—" for each while they are not known. */
export function totalsText(estimate: Estimate | null) {
  const money = (cents: number | undefined) =>
    cents === undefined ? t("estimates.noAmount") : moneyText(cents);
  return [
    { label: t("estimates.subtotal"), value: money(estimate?.subtotalCents) },
    {
      label: estimate
        ? t("estimates.taxRate", { rate: taxPercentText(estimate.taxBasisPoints) })
        : t("estimates.tax"),
      value: money(estimate?.taxCents),
    },
    { label: t("estimates.total"), value: money(estimate?.totalCents), strong: true },
  ];
}

const { lineTextMaxChars, maxQuantity, maxCents, minValidDays, maxValidDays, noteMaxChars } =
  estimateLimits;

/** What is wrong with a field, in words that fit under it. */
export function problemText(field: EstimateFormField, problem: EstimateFormProblem): string {
  if (field.endsWith(".quantity")) {
    return t("estimates.problem.quantity", { min: 1, max: maxQuantity });
  }
  if (field.endsWith(".price")) {
    if (problem === "missing") return t("estimates.problem.priceMissing");
    if (problem === "too_high") {
      return t("estimates.problem.priceTooHigh", {
        max: formatMoney(maxCents as Cents, DEFAULT_LOCALE, "USD", { trimZeroCents: true }),
      });
    }
    return t("estimates.problem.price");
  }
  if (field === "taxPercent") return t("estimates.problem.tax");
  if (field === "validDays") {
    return t("estimates.problem.validDays", { min: minValidDays, max: maxValidDays });
  }
  if (problem === "missing") return t("estimates.problem.itemMissing");
  if (problem === "invalid") return t("estimates.problem.characters");
  return t("estimates.problem.tooLong", {
    max: field === "note" ? noteMaxChars : lineTextMaxChars,
  });
}

/** Refusals after which the estimate is read again: what changed, in one line. */
const REFUSALS: Record<string, TextKey> = {
  estimate_frozen: "estimates.refused.frozen",
  estimate_approved: "estimates.refused.approved",
  estimate_replaced: "estimates.refused.replaced",
  already_decided: "estimates.refused.decided",
  estimate_expired: "estimates.refused.expired",
  job_closed: "estimates.refused.jobClosed",
  total_changed: "estimates.refused.totalChanged",
  estimate_changed: "estimates.refused.changed",
  not_newest: "estimates.refused.notNewest",
  estimate_draft: "estimates.refused.draft",
  no_lines: "estimates.refused.noLines",
};
export const refusalText = (code: string | null): string | null => {
  const key = code === null ? undefined : REFUSALS[code];
  return key ? t(key) : null;
};

/** Why an open check did not go through; it stays open, as nothing about the estimate changed. */
export const checkProblem = (code: string | null): string => {
  if (code === "no_business_address") return t("estimates.sendNoAddress");
  if (code === "rate_limited") return t("estimates.sendLimited");
  return t("estimates.checkFailed");
};

/** Why a resend did not go out; `readAgain`: because something changed. null: any other failure. */
export function resendProblem(code: string | null): { line: string; readAgain: boolean } | null {
  if (code === "no_customer_email") return { line: t("estimates.noEmail"), readAgain: true };
  if (code === "no_business_address" || code === "rate_limited") {
    return { line: checkProblem(code), readAgain: false };
  }
  const line = refusalText(code);
  return line === null ? null : { line, readAgain: true };
}
