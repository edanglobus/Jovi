// Why a settle-up is this much (B865): the tech's jobs from the jobs to settle list. Only words and
// what shows; the API groups and sums. Spec: agent-os/specs/2026-12-27-1346-settle-like-people
import { isRefused, type JobsToSettle, type Refused } from "@jovi/shared";
import { type SettleJobView, type SettleLook, settleJobView } from "./jobs-to-settle";

const SHOWN = 5;

export interface SettleWhy {
  count: number;
  jobs: SettleJobView[];
  /** Jobs past the ones shown. */
  more: number;
}

/** Null: nothing read, or its sum is not the amount asked about, so it would give a wrong reason. */
export function settleWhy(
  list: JobsToSettle | Refused | undefined,
  { techId, balanceCents }: { techId: string; balanceCents: number },
  look: SettleLook,
): SettleWhy | null {
  if (!list || isRefused(list)) return null;
  const group = list.groups.find((one) => one.techId === techId);
  if (!group || group.totalCents !== balanceCents || group.jobs.length === 0) return null;
  const jobs = group.jobs.slice(0, SHOWN).map((job) => settleJobView(job, look));
  return { count: group.jobCount, jobs, more: group.jobCount - jobs.length };
}
