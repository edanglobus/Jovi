// Owner job's reads (B187): the business time zone, the job, and the saved tech share preview
// (its follow percent fills the Tech share row). Rules in ../owner-job.ts. A refused read is its answer
// (B713): as an error, the query would keep the customer and the price on the screen.
import {
  getJobDetail,
  getMonthInsights,
  isOwners,
  listMembers,
  mayBeOwners,
  orRefused,
  previewJobPercent,
  unlessRefused,
} from "@jovi/shared";
import { useQuery } from "@tanstack/react-query";
import { api, isOffline, valueOrThrow } from "../../auth";
import { type JobHolder, type OwnerJobState, ownerJobState } from "../owner-job";

export const ownerJobKey = (businessId: string, jobId: string) => ["ownerJob", businessId, jobId];

export function useOwnerJob(businessId: string, jobId: string) {
  // Same key as the Jobs tab: one read of the business's numbers serves both.
  const numbers = useQuery({
    queryKey: ["monthInsights", businessId, null],
    queryFn: async () => valueOrThrow(await api.call(getMonthInsights, { query: { businessId } })),
  });
  const detail = useQuery({
    queryKey: [...ownerJobKey(businessId, jobId), "detail"],
    queryFn: () =>
      orRefused(
        async () =>
          valueOrThrow(await api.call(getJobDetail, { params: { jobId }, query: { businessId } }))
            .job,
      ),
  });
  const saved = useQuery({
    queryKey: [...ownerJobKey(businessId, jobId), "share"],
    queryFn: () =>
      orRefused(
        async () =>
          valueOrThrow(
            await api.call(previewJobPercent, { params: { jobId }, query: { businessId } }),
          ).preview,
      ),
  });
  const job = unlessRefused(detail.data);
  const share = unlessRefused(saved.data);

  const techId = job?.techId ?? null;
  const asksTeam = mayBeOwners(share, techId);
  const team = useQuery({
    queryKey: [...ownerJobKey(businessId, jobId), "team"],
    queryFn: async () =>
      valueOrThrow(await api.call(listMembers, { query: { businessId } })).members,
    enabled: asksTeam,
  });
  // A team that can't be read shows the percent as any other.
  let holder: JobHolder = "tech";
  if (asksTeam && team.isPending) holder = "asking";
  else if (asksTeam && isOwners(team.data ?? [], techId)) holder = "owner";

  const failed = numbers.error ?? detail.error ?? saved.error;
  const ready = numbers.data && job && share;
  const state: OwnerJobState = ownerJobState({
    isPending: numbers.isPending || detail.isPending || saved.isPending,
    data: ready ? job : undefined,
    offline: isOffline(failed),
  });
  return {
    state,
    job,
    share,
    holder,
    timeZone: numbers.data?.timeZone,
    refetch: () => {
      void numbers.refetch();
      void detail.refetch();
      void saved.refetch();
    },
  };
}
