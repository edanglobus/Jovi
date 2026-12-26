// What the estimate page and card say and show, without React (B334).
import {
  DEFAULT_LOCALE,
  type EstimateFormField,
  type EstimateFormProblem,
  type EstimateStatus,
  estimateLimits,
  estimateRefusal,
  formatDate,
} from "@jovi/shared";
import type { BadgeTone } from "@jovi/ui/web";
import { t } from "../../i18n";
import { pricedProblemText } from "../ui";

/** `businessId` only when it isn't the one the page opens by itself (B708). */
export const estimateHref = (jobId: string, businessId?: string): string =>
  `/jobs/${encodeURIComponent(jobId)}/estimate${businessId ? `?business=${businessId}` : ""}`;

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

const { minValidDays, maxValidDays } = estimateLimits;

/** What is wrong with a field, in words that fit under it. */
export const problemText = (field: EstimateFormField, problem: EstimateFormProblem): string =>
  field === "validDays"
    ? t("estimates.problem.validDays", { min: minValidDays, max: maxValidDays })
    : pricedProblemText(field, problem);

/** After such a refusal the estimate is read again: what changed, in one line. */
export const refusalText = (code: string | null): string | null => {
  const refused = estimateRefusal(code);
  return refused && t(`estimates.refused.${refused}`);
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
