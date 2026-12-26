// The owner's tech share preview for one open job (B187, F4): the saved job percent, what the
// close follows without one, and the quoted price split at a percent. Writes nothing.
// Spec: agent-os/specs/2026-12-19-0335-job-percent-screens
import {
  type Cents,
  DEFAULT_TECH_PERCENT,
  err,
  type JobPercentPreview,
  ok,
  type Result,
  taxOf,
} from "@jovi/shared";
import { pickSplitPercent, splitJob } from "../../ledger";
import type { JobPercentPeek, JobPercentPreviewRepo } from "./ports";

export interface PreviewJobPercentInput {
  businessId: string;
  jobId: string;
  /** The percent to split with; left out: the saved one, else the follow percent. */
  jobPercent?: number | undefined;
}

/** Same rounding as the close: parts paid back first, the tech's part rounds toward zero. */
function splitQuote(
  { partsCents, jobTaxBasisPoints, techSharesTax }: JobPercentPeek,
  quotedPriceCents: number,
  percent: number,
) {
  const sharedTax = techSharesTax ? taxOf(quotedPriceCents as Cents, jobTaxBasisPoints) : 0;
  const split = splitJob({
    amount: (quotedPriceCents + sharedTax) as Cents,
    partsCents: partsCents as Cents,
    partsPaidBy: "business",
    techPercent: percent,
  });
  // The contract and the database allow only whole cents and whole percents 0-100: our bug.
  if (!split.ok) throw new Error(`percent preview split failed: ${split.error}`);
  const netCents = quotedPriceCents - partsCents;
  return {
    netCents,
    techCutCents: split.value.techShare,
    businessKeepsCents: netCents - split.value.techShare,
  };
}

export const previewJobPercent =
  ({ previews }: { previews: JobPercentPreviewRepo }) =>
  async (
    userId: string,
    input: PreviewJobPercentInput,
  ): Promise<Result<JobPercentPreview, "not_found" | "illegal_status_change">> => {
    const found = await previews.peek(userId, input.businessId, input.jobId);
    if (found.outcome !== "ready") {
      return err(found.outcome === "illegal" ? "illegal_status_change" : "not_found");
    }
    const { peek } = found;
    const follow = {
      jobType: peek.jobTypePercent,
      tech: peek.techPercent,
      business: peek.businessPercent ?? DEFAULT_TECH_PERCENT,
      techOwns: peek.techOwns,
    };
    const followPercent = pickSplitPercent(follow);
    const percent = pickSplitPercent({ ...follow, job: input.jobPercent ?? peek.jobPercent });
    return ok({
      jobId: input.jobId,
      jobPercent: peek.jobPercent,
      followPercent,
      techName: peek.techName,
      percent,
      quotedPriceCents: peek.quotedPriceCents,
      partsCents: peek.partsCents,
      split:
        peek.quotedPriceCents === null ? null : splitQuote(peek, peek.quotedPriceCents, percent),
    });
  };
