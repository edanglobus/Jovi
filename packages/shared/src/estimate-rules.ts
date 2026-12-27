// What both apps know about a job's estimate (B485, moved down from the web's B334 and B532).
// The words stay in each app.
import { ESTIMATE_NUMBER_PREFIX, type Estimate } from "./contract/estimates";
import { checkEstimateForm, type EstimateFormBody, estimateForm } from "./estimate-form";

/** The job's estimate as read: `previous` is the version a draft fixes. Both null: none yet. */
export type HeldEstimate = { newest: Estimate | null; previous: Estimate | null };

/** The version that counts: an approved one wins over a draft made to fix it. */
export const countingEstimate = ({ newest, previous }: HeldEstimate): Estimate | null =>
  previous?.status === "approved" ? previous : newest;

export type EmailMark = "failed" | "waiting" | "changed";

/**
 * What is wrong with its last email (B532), or that it waits for the next day (B525); a failed one
 * wins. Only a sent one can be emailed again, and a waiting one goes out by itself.
 */
export function emailMark(estimate: Estimate | null): EmailMark | null {
  if (estimate?.status !== "sent") return null;
  if (estimate.emailFailedAt !== null) return "failed";
  if (estimate.emailWaitsUntil) return "waiting";
  return estimate.emailChanged ? "changed" : null;
}

/** The version whose email has a mark: the one shown, or the one before a draft. */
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

/** "E-1007". */
export const estimateNumberText = (estimate: Estimate): string =>
  `${ESTIMATE_NUMBER_PREFIX}${estimate.number}`;

const REFUSALS = {
  estimate_frozen: "frozen",
  estimate_approved: "approved",
  estimate_replaced: "replaced",
  already_decided: "decided",
  estimate_expired: "expired",
  job_closed: "jobClosed",
  total_changed: "totalChanged",
  estimate_changed: "changed",
  not_newest: "notNewest",
  estimate_draft: "draft",
  no_lines: "noLines",
  passed_job: "passedJob",
} as const;
export type EstimateRefusal = (typeof REFUSALS)[keyof typeof REFUSALS];

/** The short name of a refusal after which the estimate is read again; null: any other failure. */
export const estimateRefusal = (code: string | null): EstimateRefusal | null =>
  code !== null && Object.hasOwn(REFUSALS, code) ? REFUSALS[code as keyof typeof REFUSALS] : null;
