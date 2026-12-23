// The split a done close would make (B90), by the same rules as close; writes nothing.
// Spec: agent-os/specs/2026-12-14-2105-close-split-preview
import {
  type Cents,
  type ClosePreview,
  DEFAULT_TECH_PERCENT,
  defaultPaidTo,
  err,
  type MoneyParty,
  ok,
  type PartLine,
  type PaymentMethod,
  type Result,
} from "@jovi/shared";
import { balanceChange, pickSplitPercent, splitPartLines } from "../domain/split";
import type { ClosePreviewRepo } from "./ports";

export interface PreviewCloseInput {
  businessId: string;
  jobId: string;
  /** The tech the caller saw on the job (B535); left out: not checked. */
  techId?: string | undefined;
  amountCents: number;
  parts: PartLine[];
  paymentMethod: PaymentMethod;
  paidTo?: MoneyParty | undefined;
}

export type PreviewCloseError = "not_found" | "illegal_status_change" | "job_tech_changed";

const sum = (parts: PartLine[]) => parts.reduce((total, part) => total + part.costCents, 0);

export const previewClose =
  ({ previews }: { previews: ClosePreviewRepo }) =>
  async (
    userId: string,
    input: PreviewCloseInput,
  ): Promise<Result<ClosePreview, PreviewCloseError>> => {
    const view = await previews.view(userId, input.businessId, input.jobId);
    if (view.outcome !== "ready") {
      return err(view.outcome === "not_found" ? "not_found" : "illegal_status_change");
    }
    if (input.techId !== undefined && input.techId !== view.techId) return err("job_tech_changed");
    const techPercent = pickSplitPercent({
      job: view.jobPercent,
      jobType: view.jobTypePercent,
      tech: view.techPercent,
      business: view.businessPercent ?? DEFAULT_TECH_PERCENT,
    });
    const split = splitPartLines({
      amount: input.amountCents as Cents,
      parts: input.parts.map((part) => ({
        costCents: part.costCents as Cents,
        paidBy: part.paidBy,
      })),
      techPercent,
    });
    // The contract allows only whole cents and whole percents 0-100, so this is our bug.
    if (!split.ok) throw new Error(`preview split failed: ${split.error}`);
    const paidTo = input.paidTo ?? defaultPaidTo(input.paymentMethod);
    const techPartsCents = sum(input.parts.filter((part) => part.paidBy === "tech"));
    return ok({
      amountCents: input.amountCents,
      partsCents: sum(input.parts),
      techPartsCents,
      paidTo,
      techPercent,
      techCutCents: split.value.techShare - techPartsCents,
      techShareCents: split.value.techShare,
      businessShareCents: split.value.businessShare,
      balanceChangeCents: balanceChange(split.value, paidTo),
    });
  };
