// Assigns that failed after their panel closed or moved to another job (B443), as the page's banners.
import { lateFailure } from "../assign";
import { type LateFailure, useLateFailures } from "./use-late-failures";

/** What a send keeps for its banner: the job may leave the page before its answer. */
export type LateAssign = { businessId: string; jobId: string; jobTitle: string; isMove?: boolean };

/** `openJobId`: the job whose panel says its own failures; null when none does. */
export function useLateAssigns(businessId: string | null, openJobId: string | null) {
  const { late, add, drop } = useLateFailures<LateAssign>(businessId, openJobId);
  return {
    late: late.map(
      ({ code, send }): LateFailure => ({
        jobId: send.jobId,
        ...lateFailure(send.jobTitle, code, send.isMove),
        onClose: () => drop(send.jobId),
      }),
    ),
    add,
    drop,
  };
}
