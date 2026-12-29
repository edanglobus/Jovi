// Mark a job closed as not paid as paid (B933): the money is split now, by the percent, the tax rule
// and the parts of the close. Spec: agent-os/specs/2026-12-29-1700-close-not-paid
import {
  type Cents,
  err,
  type Job,
  type JobClose,
  type MoneyParty,
  ok,
  type PaymentMethod,
  type Result,
} from "@jovi/shared";
import { splitClose } from "../../ledger";
import { partsAboveAmount } from "../domain/close-rules";
import type { CloseMoney, CorrectRefusal, JobMarkPaidRepo, MarkPaidView } from "./ports";

export interface MarkPaidInput {
  businessId: string;
  jobId: string;
  amountCents: number;
  paymentMethod: PaymentMethod;
  paidTo?: MoneyParty | undefined;
  /** The person confirmed parts that cost more than the amount (B32 rule). */
  confirmPartsAboveAmount?: boolean | undefined;
}

export type MarkPaidError =
  | "not_found"
  | "illegal_status_change"
  | "idempotency_key_reused"
  | "parts_above_amount_not_confirmed";

const decide =
  (input: MarkPaidInput) =>
  (view: MarkPaidView): CloseMoney | CorrectRefusal => {
    if (
      !input.confirmPartsAboveAmount &&
      partsAboveAmount(input.amountCents as Cents, view.parts)
    ) {
      return { refused: "parts_above_amount_not_confirmed" };
    }
    const split = splitClose(
      { ...input, parts: view.parts, taxBasisPoints: view.taxBasisPoints },
      // The percent of the close stands alone: the ones set now don't count.
      { ...view, jobPercent: view.techPercent, jobTypePercent: null, businessPercent: null },
    );
    // The contract allows only whole cents, and the percent was checked at the close: our bug.
    if (!split.ok) throw new Error(`mark paid split failed: ${split.error}`);
    return {
      amountCents: input.amountCents as Cents,
      paymentMethod: input.paymentMethod,
      ...split.value,
    };
  };

export const markJobPaid =
  ({ marks }: { marks: JobMarkPaidRepo }) =>
  async (
    userId: string,
    input: MarkPaidInput,
    once: { key: string; requestHash: string },
  ): Promise<Result<{ job: Job; close: JobClose }, MarkPaidError>> => {
    const marked = await marks.markPaid(
      userId,
      { businessId: input.businessId, jobId: input.jobId, ...once },
      decide(input),
    );
    switch (marked.outcome) {
      case "closed":
      case "repeat":
        return ok(marked.answer);
      case "illegal":
        return err("illegal_status_change");
      case "reused":
        return err("idempotency_key_reused");
      default:
        return err(marked.outcome);
    }
  };
