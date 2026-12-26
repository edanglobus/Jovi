// One settle-up (F12, B194): its jobs and the totals over them. Read-only.
// Spec: agent-os/specs/2026-12-19-0130-phone-settle-ups
import type { SettleUpDetail } from "@jovi/shared";
import type { SettleUpsRepo } from "./ports";

/** null when the caller may not see the settlement. */
export const getSettleUp =
  ({ settleUps }: { settleUps: SettleUpsRepo }) =>
  async (
    userId: string,
    businessId: string,
    settlementId: string,
  ): Promise<SettleUpDetail | null> => {
    const read = await settleUps.one(userId, businessId, settlementId);
    if (read === null) return null;
    const { jobs } = read;
    const sum = (pick: (j: (typeof jobs)[number]) => number | null) =>
      jobs.reduce((total, j) => total + (pick(j) ?? 0), 0);
    return {
      timeZone: read.timeZone,
      settleUp: read.settleUp,
      closedByName: read.closedByName,
      totals: {
        // Only closing (done) and correcting a done job write a job move, so every settled job
        // was closed: the count matches the list's `jobs`.
        jobsClosed: jobs.length,
        // What the customers paid: the tax too (B721).
        collectedCents: sum((j) => j.amountCents) + sum((j) => j.taxCents ?? 0),
        taxCents: sum((j) => j.taxCents ?? 0),
        partsPaidBackCents: sum((j) => j.partsPaidCents),
        techShareCents: sum((j) => j.techShareCents),
      },
      jobs: read.jobs.map((j) => ({
        jobId: j.jobId,
        number: j.number,
        jobType: j.jobType,
        closedAt: j.closedAt,
        paymentMethod: j.paymentMethod,
        amountCents: j.amountCents,
        taxCents: j.taxCents,
      })),
    };
  };
