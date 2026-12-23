// Close a job (F4): the money is split here, by the ledger module's rules; the repo keeps it with
// the tech's ledger move in one transaction. Spec: agent-os/specs/2026-12-14-0400-close-job
import {
  type Cents,
  DEFAULT_TECH_PERCENT,
  defaultPaidTo,
  err,
  type Job,
  type JobClose,
  type MoneyParty,
  ok,
  type PartLine,
  type PaymentMethod,
  type Result,
} from "@jovi/shared";
import { type OutboxDeliverer, REQUEST_DELIVER_MAX } from "../../../platform/outbox";
import { balanceChange, pickSplitPercent, splitPartLines } from "../../ledger";
import { partsAboveAmount } from "../domain/close-rules";
import type { CloseView, CloseWrite, JobCloseRepo } from "./ports";

export type CloseJobInput = {
  businessId: string;
  jobId: string;
  /** The tech the caller saw on the job (B535). */
  techId?: string | undefined;
} & (
  | {
      result: "done";
      amountCents: number;
      parts: PartLine[];
      paymentMethod: PaymentMethod;
      paidTo?: MoneyParty | undefined;
      /** The person confirmed parts that cost more than the amount (B32 rule). */
      confirmPartsAboveAmount?: boolean | undefined;
      /** Saved on the job's customer (B124); left out: the saved one stays. */
      customerEmail?: string | undefined;
    }
  | { result: "customer_canceled"; cancelReason: string }
);

export type CloseJobError =
  | "not_found"
  | "illegal_status_change"
  | "job_tech_changed"
  | "idempotency_key_reused"
  | "parts_above_amount_not_confirmed";

/** The money to write for a done close, from the job's tech and percents. */
function decide(input: CloseJobInput, view: CloseView): CloseWrite {
  if (input.result === "customer_canceled") {
    return { result: "customer_canceled", cancelReason: input.cancelReason };
  }
  const techPercent = pickSplitPercent({
    job: view.jobPercent,
    jobType: view.jobTypePercent,
    tech: view.techPercent,
    business: view.businessPercent ?? DEFAULT_TECH_PERCENT,
  });
  const split = splitPartLines({
    amount: input.amountCents as Cents,
    parts: input.parts.map((part) => ({ costCents: part.costCents as Cents, paidBy: part.paidBy })),
    techPercent,
  });
  // The contract allows only whole cents and whole percents 0-100, so this is our bug.
  if (!split.ok) throw new Error(`close split failed: ${split.error}`);
  const paidTo = input.paidTo ?? defaultPaidTo(input.paymentMethod);
  return {
    result: "done",
    money: {
      amountCents: input.amountCents as Cents,
      parts: input.parts,
      paymentMethod: input.paymentMethod,
      paidTo,
      techPercent,
      techShareCents: split.value.techShare,
      businessShareCents: split.value.businessShare,
      balanceChangeCents: balanceChange(split.value, paidTo),
    },
  };
}

export const closeJob =
  ({ closes, outbox }: { closes: JobCloseRepo; outbox: Pick<OutboxDeliverer, "deliverDue"> }) =>
  async (
    userId: string,
    input: CloseJobInput,
    once: { key: string; requestHash: string },
  ): Promise<Result<{ job: Job; close: JobClose }, CloseJobError>> => {
    // Before the repo: a refused close writes nothing and doesn't spend the Idempotency-Key.
    if (
      input.result === "done" &&
      !input.confirmPartsAboveAmount &&
      partsAboveAmount(input.amountCents as Cents, input.parts)
    ) {
      return err("parts_above_amount_not_confirmed");
    }
    const closed = await closes.close(
      userId,
      {
        businessId: input.businessId,
        jobId: input.jobId,
        result: input.result,
        techId: input.techId,
        ...once,
        ...(input.result === "done" && input.customerEmail
          ? { customerEmail: input.customerEmail }
          : {}),
      },
      (view) => decide(input, view),
    );
    switch (closed.outcome) {
      case "closed":
        // A done close wrote the office's job_closed pushes to the outbox (B218): send them now.
        // deliverDue never throws, the timer retries.
        if (input.result === "done") await outbox.deliverDue(REQUEST_DELIVER_MAX);
        return ok(closed.answer);
      case "repeat":
        return ok(closed.answer);
      case "not_found":
        return err("not_found");
      case "illegal":
        return err("illegal_status_change");
      case "job_tech_changed":
        return err("job_tech_changed");
      case "reused":
        return err("idempotency_key_reused");
    }
  };
