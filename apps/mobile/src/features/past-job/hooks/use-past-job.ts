// Past job's reads (B314): the business time zone and the job. Rules in ../past-job.ts.
import { getJobDetail, getMonthInsights } from "@jovi/shared";
import { useQuery } from "@tanstack/react-query";
import { api, isOffline, valueOrThrow } from "../../auth";
import { type PastJobState, pastJobState } from "../past-job";

export function usePastJob(businessId: string, jobId: string) {
  // Same key as the Jobs tab: one read of the business's numbers serves both.
  const numbers = useQuery({
    queryKey: ["monthInsights", businessId, null],
    queryFn: async () => valueOrThrow(await api.call(getMonthInsights, { query: { businessId } })),
  });
  const detail = useQuery({
    queryKey: ["pastJob", businessId, jobId],
    queryFn: async () =>
      valueOrThrow(await api.call(getJobDetail, { params: { jobId }, query: { businessId } })).job,
  });
  const state: PastJobState = pastJobState({
    isPending: numbers.isPending || detail.isPending,
    data: numbers.data && detail.data ? detail.data : undefined,
    offline: isOffline(numbers.error ?? detail.error),
  });
  return {
    state,
    job: detail.data,
    timeZone: numbers.data?.timeZone,
    refetch: () => {
      void numbers.refetch();
      void detail.refetch();
    },
  };
}
