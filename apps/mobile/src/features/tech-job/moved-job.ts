// The held job after a move (B369). The page's own read can be older than the move, and a read with
// no network answers the saved copy, older too: neither may bring the old status back.
import { isRefused, type Job, type JobWork, type Refused } from "@jovi/shared";
import type { QueryClient, QueryKey } from "@tanstack/react-query";
import type { Read } from "../my-schedule";

/** What the page holds of its job. A refusal is held as an answer: no connection after it brings no customer back. */
export type HeldWork = Read<JobWork> | Refused;

/** The job's reads for every person: invalidate with it. */
export const workKey = (businessId: string, jobId: string) => ["jobWork", businessId, jobId];
/** One person's read of the job (a saved copy is theirs only): read and set with it. */
export const workKeyFor = (userId: string | undefined, businessId: string, jobId: string) => [
  ...workKey(businessId, jobId),
  userId,
];

/** Stops a read on its way, shows the moved job at once, then reads it again. */
export async function showMovedJob(
  queryClient: QueryClient,
  queryKey: QueryKey,
  job: Job,
): Promise<void> {
  await queryClient.cancelQueries({ queryKey });
  queryClient.setQueryData<HeldWork>(queryKey, (old) =>
    old && !isRefused(old) ? { ...old, value: { ...old.value, job } } : old,
  );
  // Not awaited: the next step must not stay busy for a slow read.
  void queryClient.invalidateQueries({ queryKey });
}

/**
 * The API took the job's close: the page holds nothing of it, and a read on its way brings nothing
 * back. An open page reads again and shows it gone.
 */
export function dropHeldJob(queryClient: QueryClient, queryKey: QueryKey): void {
  void queryClient.resetQueries({ queryKey });
}

/** With no network a read answers the saved copy, kept before the move: what is held is newer, a refusal too. */
export const keepHeld = (held: HeldWork | undefined, read: HeldWork): HeldWork =>
  held && !isRefused(read) && read.saved ? held : read;
