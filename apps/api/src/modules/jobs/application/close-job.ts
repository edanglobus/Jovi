// Close a job (F4): the money is split here, by the ledger module's rules; the repo keeps it with
// the tech's ledger move in one transaction. Spec: agent-os/specs/2026-12-14-0400-close-job
import {
  type Cents,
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
import { keptParts, percentOf, splitClose } from "../../ledger";
import { linesAboveAmount, partsAboveAmount } from "../domain/close-rules";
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
      /** Inside the amount, its own line for the customer (B1008). */
      serviceFeeCents?: number | undefined;
      paymentMethod: PaymentMethod;
      paidTo?: MoneyParty | undefined;
      /** Tax on top (B718). Left out or null: no tax. */
      taxBasisPoints?: number | null | undefined;
      /** The person confirmed parts that cost more than the amount (B32 rule). */
      confirmPartsAboveAmount?: boolean | undefined;
      /** Saved on the job's customer (B124); left out: the saved one stays. */
      customerEmail?: string | undefined;
      /** For the next visit to this customer at this address (B866). */
      nextTimeNote?: string | undefined;
    }
  | {
      /** Done, the customer pays later (B933). No price yet: no `amountCents`. */
      result: "not_paid";
      amountCents?: number | undefined;
      parts: PartLine[];
      serviceFeeCents?: number | undefined;
      taxBasisPoints?: number | null | undefined;
      confirmPartsAboveAmount?: boolean | undefined;
      customerEmail?: string | undefined;
      nextTimeNote?: string | undefined;
    }
  | { result: "customer_canceled"; cancelReason: string }
);

export type CloseJobError =
  | "not_found"
  | "illegal_status_change"
  | "invoice_paid"
  | "job_tech_changed"
  | "idempotency_key_reused"
  | "lines_above_amount"
  | "parts_above_amount_not_confirmed";

/** The money to write for a done close, from the job's tech and percents. */
function decide(input: CloseJobInput, view: CloseView): CloseWrite {
  if (input.result === "customer_canceled") {
    return { result: "customer_canceled", cancelReason: input.cancelReason };
  }
  if (input.result === "not_paid") {
    return {
      result: "not_paid",
      agreed: {
        amountCents: (input.amountCents ?? null) as Cents | null,
        parts: keptParts(input.parts, view),
        serviceFeeCents: input.serviceFeeCents ?? null,
        taxBasisPoints: input.taxBasisPoints ?? null,
        techPercent: percentOf(view),
        techSharesTax: view.techSharesTax,
        techOwns: view.techOwns,
      },
    };
  }
  const split = splitClose(input, view);
  // The contract allows only whole cents and whole percents 0-100, so this is our bug.
  if (!split.ok) throw new Error(`close split failed: ${split.error}`);
  return {
    result: "done",
    money: {
      amountCents: input.amountCents as Cents,
      paymentMethod: input.paymentMethod,
      serviceFeeCents: input.serviceFeeCents ?? null,
      ...split.value,
    },
  };
}

/** What the typed amount can't hold, or not without the person's yes. */
function refusedAmount(input: CloseJobInput) {
  if (input.result === "customer_canceled") return null;
  // Not paid can have no price yet, but then no fee and no customer's price either.
  if (linesAboveAmount((input.amountCents ?? 0) as Cents, input.serviceFeeCents, input.parts)) {
    return "lines_above_amount" as const;
  }
  if (input.amountCents === undefined) return null;
  const amountCents = input.amountCents as Cents;
  return !input.confirmPartsAboveAmount && partsAboveAmount(amountCents, input.parts)
    ? ("parts_above_amount_not_confirmed" as const)
    : null;
}

export const closeJob =
  ({ closes, outbox }: { closes: JobCloseRepo; outbox: Pick<OutboxDeliverer, "deliverDue"> }) =>
  async (
    userId: string,
    input: CloseJobInput,
    once: { key: string; requestHash: string },
  ): Promise<Result<{ job: Job; close: JobClose }, CloseJobError>> => {
    // Before the repo: a refused close writes nothing and doesn't spend the Idempotency-Key.
    const refused = refusedAmount(input);
    if (refused) return err(refused);
    const closed = await closes.close(
      userId,
      {
        businessId: input.businessId,
        jobId: input.jobId,
        result: input.result,
        techId: input.techId,
        ...once,
        ...(input.result !== "customer_canceled" && input.customerEmail
          ? { customerEmail: input.customerEmail }
          : {}),
        ...(input.result !== "customer_canceled" && input.nextTimeNote
          ? { nextTimeNote: input.nextTimeNote }
          : {}),
      },
      (view) => decide(input, view),
    );
    switch (closed.outcome) {
      case "closed":
        // A done close wrote the office's job_closed pushes to the outbox (B218): send them now.
        // deliverDue never throws, the timer retries.
        if (input.result !== "customer_canceled") await outbox.deliverDue(REQUEST_DELIVER_MAX);
        return ok(closed.answer);
      case "repeat":
        return ok(closed.answer);
      case "not_found":
        return err("not_found");
      case "illegal":
        return err("illegal_status_change");
      case "job_tech_changed":
        return err("job_tech_changed");
      case "invoice_paid":
        return err("invoice_paid");
      case "reused":
        return err("idempotency_key_reused");
    }
  };
