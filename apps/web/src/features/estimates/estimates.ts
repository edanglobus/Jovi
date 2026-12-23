// What the estimate page and card say and show, without React (B334).
import {
  checkEstimateForm,
  DEFAULT_LOCALE,
  ESTIMATE_NUMBER_PREFIX,
  type Estimate,
  type EstimateFormBody,
  type EstimateFormField,
  type EstimateFormProblem,
  type EstimateStatus,
  estimateForm,
  estimateLimits,
  formatDate,
} from "@jovi/shared";
import type { BadgeTone } from "@jovi/ui/web";
import { type TextKey, t } from "../../i18n";
import { pricedProblemText } from "../ui";

/** The job's estimate as read: `previous` is the version a draft fixes. Both null: none yet. */
export type HeldEstimate = { newest: Estimate | null; previous: Estimate | null };

/** The version that counts: an approved one wins over a draft made to fix it. */
export const countingEstimate = ({ newest, previous }: HeldEstimate): Estimate | null =>
  previous?.status === "approved" ? previous : newest;

export const estimateHref = (jobId: string): string =>
  `/jobs/${encodeURIComponent(jobId)}/estimate`;

/** "E-1007". */
export const numberText = (estimate: Estimate): string =>
  `${ESTIMATE_NUMBER_PREFIX}${estimate.number}`;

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

const { minValidDays, maxValidDays } = estimateLimits;

/** What is wrong with a field, in words that fit under it. */
export const problemText = (field: EstimateFormField, problem: EstimateFormProblem): string =>
  field === "validDays"
    ? t("estimates.problem.validDays", { min: minValidDays, max: maxValidDays })
    : pricedProblemText(field, problem);

/** Refusals after which the estimate is read again: what changed, in one line. */
const REFUSALS: Record<string, TextKey> = {
  estimate_frozen: "estimates.refused.frozen",
  estimate_approved: "estimates.refused.approved",
  estimate_replaced: "estimates.refused.replaced",
  already_decided: "estimates.refused.decided",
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
