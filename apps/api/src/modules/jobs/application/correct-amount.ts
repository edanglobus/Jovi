// Correct a done job's amount (owner, F4): split again with the job's saved percent, parts and
// payer; the repo writes a correction entry for the difference. Spec:
// agent-os/specs/2026-12-14-0600-ledger-balance
import { type Cents, type CorrectionPreview, err, ok, type Result } from "@jovi/shared";
import { balanceChange, splitPartLines } from "../../ledger";
import type {
  CorrectAnswer,
  CorrectionPreviewRepo,
  CorrectMoney,
  CorrectView,
  JobCorrectRepo,
} from "./ports";

export interface CorrectAmountInput {
  businessId: string;
  jobId: string;
  amountCents: number;
}

export type CorrectAmountError = "not_found" | "illegal_status_change" | "idempotency_key_reused";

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
      case "reused":
        return err("idempotency_key_reused");
    }
  };

export interface PreviewCorrectionInput {
  businessId: string;
  jobId: string;
  amountCents?: number | undefined;
}

/** The business's cut: its share less the parts it paid back to itself. */
const businessKeeps = (view: CorrectView, businessShareCents: number): number =>
  view.parts
    .filter((part) => part.paidBy === "business")
    .reduce((rest, part) => rest - part.costCents, businessShareCents);

/**
 * The saved money and the split a correction to `amountCents` would save (B240). Runs the same
 * `decide` as the correction, so the preview and the save never disagree. Writes nothing.
 */
export const previewCorrection =
  ({ previews }: { previews: CorrectionPreviewRepo }) =>
  async (
    userId: string,
    input: PreviewCorrectionInput,
  ): Promise<Result<CorrectionPreview, "not_found" | "illegal_status_change">> => {
    const found = await previews.peek(userId, input.businessId, input.jobId);
    if (found.outcome !== "ready") {
      return err(found.outcome === "illegal" ? "illegal_status_change" : "not_found");
    }
    const { peek } = found;
    const splitOf = (money: Omit<CorrectMoney, "balanceChangeCents">) => ({
      amountCents: money.amountCents,
      techShareCents: money.techShareCents,
      businessShareCents: money.businessShareCents,
      businessKeepsCents: businessKeeps(peek, money.businessShareCents),
    });
    return ok({
      techPercent: peek.techPercent,
      partsCents: peek.parts.reduce((sum, part) => sum + part.costCents, 0),
      paidTo: peek.paidTo,
      now: splitOf(peek),
      after: input.amountCents === undefined ? null : splitOf(decide(input.amountCents, peek)),
    });
  };
