// The open job's detail (B157): asked when a row opens, dropped from memory with the drawer.
import type { JobDetail } from "@jovi/shared";
import { useQuery } from "@tanstack/react-query";
import { useWasRefused } from "../../ui";
import { readJobDetail } from "../api";

/** What the drawer shows below the row's part. */
export type JobDetailView =
  /** `refused`: gone, or no longer theirs to read, until it is read again. */
  | { state: "loading"; refused: boolean }
  | { state: "error"; refused: boolean; onRetry: () => void }
  /** `readAt`: when it was read, to tell it from a newer row. */
  | { state: "ready"; job: JobDetail; readAt: number };

/** No longer theirs to read, also while it is asked again: nothing of the job may show. */
export const isRefused = (detail: JobDetailView) => detail.state !== "ready" && detail.refused;

/** Under ["jobs"], so every jobs reload reads it again. */
export const jobDetailKey = (businessId: string | null, jobId: string | null) =>
  ["jobs", "detail", businessId, jobId] as const;

export function useJobDetail(businessId: string | null, jobId: string | null): JobDetailView {
  const query = useQuery({
    queryKey: jobDetailKey(businessId, jobId),
    queryFn: () => readJobDetail(businessId as string, jobId as string),
    enabled: businessId !== null && jobId !== null,
    staleTime: 0,
    // Contact and notes leave memory with the drawer.
    gcTime: 0,
  });
  // Refused: gone, or no longer theirs. What was read before must not stay on screen.
  const refused = useWasRefused(query, `${businessId} ${jobId}`);
  if (query.data && !refused) {
    return { state: "ready", job: query.data, readAt: query.dataUpdatedAt };
  }
  if (query.isError) return { state: "error", refused, onRetry: () => void query.refetch() };
  return { state: "loading", refused };
}
