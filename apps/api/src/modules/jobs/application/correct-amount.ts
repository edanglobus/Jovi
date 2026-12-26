// Correct a done job's amount or tech share (owner, F4): split again with the new or saved
// percent, parts and payer; the repo writes a correction entry for the difference. Specs:
// agent-os/specs/2026-12-14-0600-ledger-balance, 2026-12-19-0130-job-tech-share-change (B260)
import { type Cents, type CorrectionPreview, err, ok, type Result, taxOf } from "@jovi/shared";
import { balanceChange, splitPartLines } from "../../ledger";
import { partsAboveAmount } from "../domain/close-rules";
import type {
  CorrectAnswer,
  CorrectionPreviewRepo,
  CorrectMoney,
  CorrectRefusal,
  CorrectView,
  JobCorrectRepo,
} from "./ports";

export interface CorrectAmountInput {
  businessId: string;
  jobId: string;
  amountCents: number;
  /** Why the owner corrected the amount, trimmed (B259). */
  reason: string;
  /** The person confirmed parts that cost more than the new amount (B78). */
  confirmPartsAboveAmount?: boolean | undefined;
  /** The tech's new whole percent; left out keeps the saved one (B260). */
  techPercent?: number | undefined;
  /** The new tax rate (B718); left out keeps the saved one, null is no tax. */
  taxBasisPoints?: number | null | undefined;
}

export type CorrectAmountError =
  | "not_found"
  | "illegal_status_change"
  | "idempotency_key_reused"
  | "parts_above_amount_not_confirmed";

type NewMoney = Pick<CorrectAmountInput, "amountCents" | "techPercent" | "taxBasisPoints">;

function decide({ amountCents, techPercent, ...sent }: NewMoney, view: CorrectView): CorrectMoney {
  const taxBasisPoints =
    sent.taxBasisPoints === undefined ? view.taxBasisPoints : sent.taxBasisPoints;
  const taxCents = taxOf(amountCents as Cents, taxBasisPoints);
  const split = splitPartLines({
    amount: amountCents as Cents,
    parts: view.parts,
    techPercent: techPercent ?? view.techPercent,
    sharedTaxCents: view.techSharesTax ? taxCents : 0,
  });
  // The contract allows only whole cents and whole percents 0-100: our bug.
  if (!split.ok) throw new Error(`correction split failed: ${split.error}`);
  return {
    amountCents: amountCents as Cents,
    taxBasisPoints,
    taxCents,
    techPercent,
    techShareCents: split.value.techShare,
    businessShareCents: split.value.businessShare,
    balanceChangeCents: balanceChange(split.value, view.paidTo, taxCents),
  };
}

/** Same confirm as at close (B35): parts above the new amount need the person's yes. */
const decideConfirmed =
  (input: CorrectAmountInput) =>
  (view: CorrectView): CorrectMoney | CorrectRefusal =>
    !input.confirmPartsAboveAmount && partsAboveAmount(input.amountCents as Cents, view.parts)
      ? { refused: "parts_above_amount_not_confirmed" }
      : decide(input, view);

export const correctJobAmount =
  ({ corrections }: { corrections: JobCorrectRepo }) =>
  async (
    userId: string,
    input: CorrectAmountInput,
    once: { key: string; requestHash: string },
  ): Promise<Result<CorrectAnswer, CorrectAmountError>> => {
    const corrected = await corrections.correct(
      userId,
      { businessId: input.businessId, jobId: input.jobId, reason: input.reason, ...once },
      decideConfirmed(input),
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
      case "parts_above_amount_not_confirmed":
        return err("parts_above_amount_not_confirmed");
    }
  };

export interface PreviewCorrectionInput {
  businessId: string;
  jobId: string;
  amountCents?: number | undefined;
  /** The tech's new whole percent (B260). */
  techPercent?: number | undefined;
  /** The new tax rate (B718). */
  taxBasisPoints?: number | undefined;
}

/** The business's cut: its share less the parts it paid back to itself. */
const businessKeeps = (view: CorrectView, businessShareCents: number): number =>
  view.parts
    .filter((part) => part.paidBy === "business")
    .reduce((rest, part) => rest - part.costCents, businessShareCents);

/**
 * The saved money and the split a correction to `amountCents`, `techPercent` and `taxBasisPoints`
 * would save (B240, B260, B718); a missing one keeps the saved value. Runs the same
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
      taxBasisPoints: money.taxBasisPoints,
      taxCents: money.taxCents,
      totalCents: money.amountCents + money.taxCents,
      techShareCents: money.techShareCents,
      businessShareCents: money.businessShareCents,
      businessKeepsCents: businessKeeps(peek, money.businessShareCents),
    });
    const { amountCents, techPercent, taxBasisPoints } = input;
    const changes = [amountCents, techPercent, taxBasisPoints].some((sent) => sent !== undefined);
    return ok({
      techPercent: peek.techPercent,
      partsCents: peek.parts.reduce((sum, part) => sum + part.costCents, 0),
      paidTo: peek.paidTo,
      now: splitOf(peek),
      after: changes
        ? splitOf(
            decide(
              { amountCents: amountCents ?? peek.amountCents, techPercent, taxBasisPoints },
              peek,
            ),
          )
        : null,
    });
  };
