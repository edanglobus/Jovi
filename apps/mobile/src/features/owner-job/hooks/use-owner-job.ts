// Owner job's reads (B187): the business time zone, the job, and the saved tech share preview
// (its follow percent fills the Tech share row). Rules in ../owner-job.ts. A refused read is its answer
// (B713): as an error, the query would keep the customer and the price on the screen.
import {
  getJobDetail,
  isOwners,
  isRefused,
  listMembers,
  mayBeOwners,
  orRefused,
  previewJobPercent,
  unlessRefused,
} from "@jovi/shared";
import { useQuery } from "@tanstack/react-query";
import { api, isOffline, useSignedIn, valueOrThrow } from "../../auth";
import { leaveSavedReads } from "../../my-schedule";
import { businessTimeZoneQuery } from "../../shell";
import { type JobHolder, type OwnerJobState, ownerJobState } from "../owner-job";

export const ownerJobKey = (businessId: string, jobId: string) => ["ownerJob", businessId, jobId];

export function useOwnerJob(businessId: string, jobId: string) {
  const userId = useSignedIn()?.userId;
  // The page waits for this, so it is the small read the Jobs tab already made, not the month's numbers.
  const zone = useQuery(businessTimeZoneQuery(businessId));
  const detail = useQuery({
    queryKey: [...ownerJobKey(businessId, jobId), "detail"],
    queryFn: async () => {
      const answer = await orRefused(
        async () =>
          valueOrThrow(await api.call(getJobDetail, { params: { jobId }, query: { businessId } }))
            .job,
      );
      // Their own job was kept on the phone: a job that is not theirs to see leaves it too (8.6).
      if (isRefused(answer) && userId) await leaveSavedReads(userId, businessId, jobId);
      return answer;
    },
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

  const failed = zone.error ?? detail.error ?? saved.error;
  const ready = zone.data && job && share;
  const state: OwnerJobState = ownerJobState({
    isPending: zone.isPending || detail.isPending || saved.isPending,
    data: ready ? job : undefined,
    // A held refusal is newer than no connection: the copy on the phone must not take its place.
    offline: isOffline(failed) && !isRefused(detail.data),
  });
  return {
    state,
    job,
    share,
    holder,
    timeZone: zone.data,
    refetch: () => {
      void zone.refetch();
      void detail.refetch();
      void saved.refetch();
    },
  };
}
