// A tech takes back a job they just added (B435). The database decides who and until when.
// Spec: agent-os/specs/2026-12-23-0032-tech-adds-job
import type { OwnJobsRepo, UndoOwnJobOutcome } from "./ports";

export const undoOwnJob =
  ({ ownJobs }: { ownJobs: OwnJobsRepo }) =>
  (userId: string, input: { businessId: string; jobId: string }): Promise<UndoOwnJobOutcome> =>
    ownJobs.undo(userId, input.businessId, input.jobId);
