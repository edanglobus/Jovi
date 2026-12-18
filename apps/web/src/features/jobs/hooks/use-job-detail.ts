// The open job's detail (B157): asked when a row opens, dropped from memory with the drawer.
import type { JobDetail } from "@jovi/shared";
import { useQuery } from "@tanstack/react-query";
import { readJobDetail } from "../api";

/** What the drawer shows below the row's part. */
export type JobDetailView =
  | { state: "loading" }
  | { state: "error"; onRetry: () => void }
  | { state: "ready"; job: JobDetail };

export function useJobDetail(businessId: string | null, jobId: string | null): JobDetailView {
  const query = useQuery({
    queryKey: ["jobs", "detail", businessId, jobId],
    queryFn: () => readJobDetail(businessId as string, jobId as string),
    enabled: businessId !== null && jobId !== null,
    staleTime: 0,
    // Contact and notes leave memory with the drawer.
    gcTime: 0,
  });
  if (query.data) return { state: "ready", job: query.data };
  if (query.isError) return { state: "error", onRetry: () => void query.refetch() };
  return { state: "loading" };
}
