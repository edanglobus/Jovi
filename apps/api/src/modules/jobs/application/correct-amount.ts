// Correct a done job's amount (owner, F4): split again with the job's saved percent, parts and
// payer; the repo writes a correction entry for the difference. Spec:
// agent-os/specs/2026-12-14-0600-ledger-balance
import { type Cents, err, ok, type Result } from "@jovi/shared";
import { balanceChange, splitPartLines } from "../../ledger";
import type { CorrectAnswer, CorrectMoney, CorrectView, JobCorrectRepo } from "./ports";

export interface CorrectAmountInput {
  businessId: string;
  jobId: string;
  amountCents: number;
}

export type CorrectAmountError =
  | "not_found"
  | "illegal_status_change"
  | "job_settled"
  | "idempotency_key_reused";

function decide(amountCents: number, view: CorrectView): CorrectMoney {
  const split = splitPartLines({
    amount: amountCents as Cents,
    parts: view.parts,
    techPercent: view.techPercent,
  });
  // The contract allows only whole cents, and the saved percent is whole 0-100: our bug.
  if (!split.ok) throw new Error(`correction split failed: ${split.error}`);
  return {
    amountCents: amountCents as Cents,
    techShareCents: split.value.techShare,
    businessShareCents: split.value.businessShare,
    balanceChangeCents: balanceChange(split.value, view.paidTo),
  };
}

export const correctJobAmount =
  ({ corrections }: { corrections: JobCorrectRepo }) =>
  async (
    userId: string,
    input: CorrectAmountInput,
    once: { key: string; requestHash: string },
  ): Promise<Result<CorrectAnswer, CorrectAmountError>> => {
    const corrected = await corrections.correct(
      userId,
      { businessId: input.businessId, jobId: input.jobId, ...once },
      (view) => decide(input.amountCents, view),
    );
    switch (corrected.outcome) {
      case "corrected":
      case "repeat":
        return ok(corrected.answer);
      case "not_found":
        return err("not_found");
      case "illegal":
        return err("illegal_status_change");
      case "settled":
        return err("job_settled");
      case "reused":
        return err("idempotency_key_reused");
    }
  };
