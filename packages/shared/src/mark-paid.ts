// The rules of Mark paid on a job closed as not paid (B933), for both apps: who sees it, what is typed, and
// what an answer means. The API splits the money then, by the percent of the close.
// Spec: agent-os/specs/2026-12-29-1700-close-not-paid
import { type MethodPick, missingForClose } from "./close-job";
import { MAX_CLOSE_CENTS } from "./constants/limits";
import { isGoneCode } from "./contract/api-failure";
import { defaultPaidTo, type JobDetail, type markJobPaid, type NotPaid } from "./contract/jobs";
import { type Cents, centsOfText } from "./money";
import { taxOf } from "./tax";

/** For whoever closes jobs: their own, or any with `job.view_all`. Display only; the API decides. */
export const markPaidShown = (
  job: Pick<JobDetail, "status" | "notPaid" | "techId"> | null,
  actions: readonly string[],
  userId: string | null,
): boolean =>
  job?.status === "done" &&
  Boolean(job.notPaid) &&
  actions.includes("job.close") &&
  (actions.includes("job.view_all") || (userId !== null && job.techId === userId));

export interface PaidDraft extends MethodPick {
  amount: string;
}

/** The price it closed with, when there was one. How they paid is never guessed. */
export const startPaid = ({ amountCents }: Pick<NotPaid, "amountCents">): PaidDraft => ({
  amount: amountCents === null ? "" : (amountCents / 100).toFixed(2),
  paymentMethod: null,
  paidTo: "tech",
  paidToByHand: false,
});

/** Null: blank, not money, or more than a job can close at. */
function typedPrice({ amount }: PaidDraft): number | null {
  const cents = centsOfText(amount);
  return typeof cents === "number" && cents <= MAX_CLOSE_CENTS ? cents : null;
}

/** With the tax of the close; null while the price can't be read. */
export function paidTotal(
  draft: PaidDraft,
  { taxBasisPoints }: Pick<NotPaid, "taxBasisPoints">,
): number | null {
  const cents = typedPrice(draft);
  return cents === null ? null : cents + taxOf(cents as Cents, taxBasisPoints ?? null);
}

export type MarkPaidBody = (typeof markJobPaid)["body"]["_input"];

/** Null while the price or how they paid is missing. */
export function paidBody(
  businessId: string,
  draft: PaidDraft,
  asks: { who: boolean },
): MarkPaidBody | null {
  const amountCents = typedPrice(draft);
  const { paymentMethod, paidTo } = draft;
  if (amountCents === null || paymentMethod === null) return null;
  return {
    businessId,
    amountCents,
    paymentMethod,
    // Not asked of an owner's own job: it is all theirs.
    paidTo: asks.who ? paidTo : defaultPaidTo(paymentMethod),
  };
}

export const missingForPaid = (draft: PaidDraft) => missingForClose({ ...draft, other: false });

/** The job was paid or changed by somebody else: nothing more to press here. */
export const isPaidElsewhere = (code: string | null): boolean =>
  code === "illegal_status_change" || isGoneCode(code);
