// Mark paid on a job closed as not paid (B933): what is typed, and an answer in words. The API splits the money
// then, by the percent of the close. Spec: agent-os/specs/2026-12-29-1700-close-not-paid
import {
  type CallInput,
  defaultPaidTo,
  type JobDetail,
  type MethodPick,
  type markJobPaid,
  type NotPaid,
  taxRateText,
} from "@jovi/shared";
import { t } from "../../i18n";
import { correctionCents, isNetworkFailure } from "../ui";
import { customerPays, mayHaveSaved } from "./close";

/** The job as its row or its panel has it. */
export interface UnpaidJob {
  id: string;
  techId: string | null;
  techName: string | null;
  customerName: string | null;
  notPaid: NotPaid;
}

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
export const startPaid = ({ amountCents }: NotPaid): PaidDraft => ({
  amount: amountCents === null ? "" : (amountCents / 100).toFixed(2),
  paymentMethod: null,
  paidTo: "tech",
  paidToByHand: false,
});

/** With the tax of the close; null while the price can't be read. */
export const paidTotal = ({ amount }: PaidDraft, { taxBasisPoints }: NotPaid): number | null =>
  customerPays({ amount, tax: taxRateText(taxBasisPoints ?? null) });

type PaidBody = CallInput<typeof markJobPaid>["body"];

/** Null while the price or how they paid is missing. */
export function paidBody(businessId: string, draft: PaidDraft, asks: { who: boolean }) {
  const amountCents = correctionCents(draft.amount);
  const { paymentMethod, paidTo } = draft;
  if (amountCents === null || paymentMethod === null) return null;
  return {
    businessId,
    amountCents,
    paymentMethod,
    // Not asked of an owner's own job: it is all theirs.
    paidTo: asks.who ? paidTo : defaultPaidTo(paymentMethod),
  } satisfies PaidBody;
}

export const missingForPaid = ({
  amount,
  paymentMethod,
}: PaidDraft): "price" | "how" | "priceAndHow" | null => {
  const hasPrice = amount.trim() !== "";
  if (hasPrice) return paymentMethod === null ? "how" : null;
  return paymentMethod === null ? "priceAndHow" : "price";
};

/** The job was paid or changed by somebody else: nothing more to press here. */
export const isPaidElsewhere = (code: string | null) =>
  code === "illegal_status_change" || code === "not_found" || code === "permission_denied";

export function paidProblem(code: string | null): string {
  if (isPaidElsewhere(code)) return t("jobs.close.changed");
  if (isNetworkFailure(code)) return t("jobs.share.offline");
  if (code === "rate_limited") return t("jobs.close.tooMany");
  if (mayHaveSaved(code)) return t("jobs.markPaid.noAnswer");
  return t("jobs.markPaid.failed");
}
