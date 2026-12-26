// The split a done close would make (B90), by the same rules as close; writes nothing.
// Spec: agent-os/specs/2026-12-14-2105-close-split-preview
import {
  type ClosePreview,
  err,
  type MoneyParty,
  ok,
  type PartLine,
  type PaymentMethod,
  type Result,
} from "@jovi/shared";
import { splitClose } from "../domain/split";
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
  /** Left out: the job's own rate. Null: no tax. */
  taxBasisPoints?: number | null | undefined;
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
    const split = splitClose(input, view);
    // The contract allows only whole cents and whole percents 0-100, so this is our bug.
    if (!split.ok) throw new Error(`preview split failed: ${split.error}`);
    const { parts, techSharesTax: _, ...money } = split.value;
    const techPartsCents = sum(parts.filter((part) => part.paidBy === "tech"));
    return ok({
      amountCents: input.amountCents,
      totalCents: input.amountCents + money.taxCents,
      partsCents: sum(parts),
      techPartsCents,
      techCutCents: money.techShareCents - techPartsCents,
      ...money,
    });
  };
