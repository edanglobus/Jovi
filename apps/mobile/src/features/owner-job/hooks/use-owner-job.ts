// Owner job's reads (B187): the business time zone, the job, and the saved tech share preview
// (its follow percent fills the Tech share row). Rules in ../owner-job.ts.
import { getJobDetail, getMonthInsights, previewJobPercent } from "@jovi/shared";
import { useQuery } from "@tanstack/react-query";
import { api, isOffline, valueOrThrow } from "../../auth";
import { type OwnerJobState, ownerJobState } from "../owner-job";

export const ownerJobKey = (businessId: string, jobId: string) => ["ownerJob", businessId, jobId];

export function useOwnerJob(businessId: string, jobId: string) {
  // Same key as the Jobs tab: one read of the business's numbers serves both.
  const numbers = useQuery({
    queryKey: ["monthInsights", businessId, null],
    queryFn: async () => valueOrThrow(await api.call(getMonthInsights, { query: { businessId } })),
  });
  const detail = useQuery({
    queryKey: [...ownerJobKey(businessId, jobId), "detail"],
    queryFn: async () =>
      valueOrThrow(await api.call(getJobDetail, { params: { jobId }, query: { businessId } })).job,
  });
  const saved = useQuery({
    queryKey: [...ownerJobKey(businessId, jobId), "share"],
    queryFn: async () =>
      valueOrThrow(await api.call(previewJobPercent, { params: { jobId }, query: { businessId } }))
        .preview,
  });

  const failed = numbers.error ?? detail.error ?? saved.error;
  const ready = numbers.data && detail.data && saved.data;
  const state: OwnerJobState = ownerJobState({
    isPending: numbers.isPending || detail.isPending || saved.isPending,
    data: ready ? detail.data : undefined,
    offline: isOffline(failed),
  });
  return {
    state,
    job: detail.data,
    share: saved.data,
    timeZone: numbers.data?.timeZone,
    refetch: () => {
      void numbers.refetch();
      void detail.refetch();
      void saved.refetch();
    },
  };
}
