// The estimate form both apps use (B334): the shared priced form and how many days it is valid.
// Spec: agent-os/specs/2026-12-22-2307-estimate-screens
import { type Estimate, estimateLimits } from "./contract/estimates";
import type { JobStatus } from "./contract/jobs";
import {
  checkPricedForm,
  EMPTY_PRICED_LINE,
  isBlankPricedLine,
  type PricedForm,
  type PricedFormBody,
  type PricedFormField,
  type PricedFormLine,
  type PricedFormProblem,
  type PricedFormProblems,
  pricedForm,
  pricedFormChanged,
  readNumber,
} from "./priced-form";

export type EstimateFormLine = PricedFormLine;
/** Everything as typed. */
export type EstimateForm = PricedForm & { validDays: string };

export type EstimateFormField = PricedFormField | "validDays";
export type EstimateFormProblem = PricedFormProblem;
export type EstimateFormProblems = Partial<Record<EstimateFormField, EstimateFormProblem>>;

/** What createEstimate and editEstimate take, without the business. */
export type EstimateFormBody = PricedFormBody & { validDays: number };
export type EstimateFormCheck =
  | { ok: true; body: EstimateFormBody }
  | { ok: false; problems: EstimateFormProblems };

export const EMPTY_ESTIMATE_LINE = EMPTY_PRICED_LINE;
/** A line with every field blank is not an item: it is dropped on save. */
export const isBlankEstimateLine = isBlankPricedLine;

/** The estimate as text to edit; null is a new one, which starts with `startRate` (`pricedForm`). */
export const estimateForm = (estimate: Estimate | null, startRate?: number): EstimateForm => ({
  ...pricedForm(estimate, startRate),
  validDays: String(estimate?.validDays ?? estimateLimits.defaultValidDays),
});

/** True once anything typed differs from the saved estimate (null: from the form a new one starts with). */
export const estimateFormChanged = (
  form: EstimateForm,
  estimate: Estimate | null,
  startRate?: number,
): boolean =>
  form.validDays !== estimateForm(estimate).validDays ||
  pricedFormChanged(form, estimate, startRate);

/** The body to send, or what is wrong by field, in the order the fields show. */
export function checkEstimateForm(form: EstimateForm): EstimateFormCheck {
  const priced = checkPricedForm(form);
  const { minValidDays, maxValidDays } = estimateLimits;
  const days = readNumber(form.validDays, minValidDays, maxValidDays);
  if (priced.ok && "value" in days) {
    return { ok: true, body: { ...priced.body, validDays: days.value } };
  }
  const problems: PricedFormProblems = priced.ok ? {} : priced.problems;
  const { note, ...first } = problems;
  return {
    ok: false,
    problems: {
      ...first,
      ...("problem" in days && { validDays: days.problem }),
      ...(note && { note }),
    },
  };
}

/** A done or canceled job's estimate is only read. */
export const isJobOpen = (status: JobStatus): boolean => status !== "done" && status !== "canceled";

export type EstimateAction = "edit" | "send" | "resend" | "revise" | "decide";

/** What a person may do with the job's estimate now (null: none yet). Display only: the API decides. */
export function estimateActions(
  estimate: Pick<Estimate, "status" | "emailFailedAt" | "emailChanged"> | null,
  { jobOpen, canDecide }: { jobOpen: boolean; canDecide: boolean },
): EstimateAction[] {
  if (!jobOpen) return [];
  const decide: EstimateAction[] = canDecide ? ["decide"] : [];
  switch (estimate?.status) {
    case undefined:
      return ["edit"];
    case "draft":
      return ["edit", "send", ...decide];
    case "sent": {
      const isMarked = estimate.emailFailedAt !== null || estimate.emailChanged;
      return [...(isMarked ? (["resend"] as const) : []), "revise", ...decide];
    }
    case "expired":
      return ["revise", ...decide];
    case "declined":
      return ["revise"];
    default:
      return [];
  }
}
