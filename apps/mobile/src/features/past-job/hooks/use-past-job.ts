// Past job's reads (B314): the business time zone and the job. Rules in ../past-job.ts. A refused job is
// the read's answer (B713): as an error, the query would keep it on the screen.
import { getJobDetail, orRefused, unlessRefused } from "@jovi/shared";
import { useQuery } from "@tanstack/react-query";
import { api, isOffline, valueOrThrow } from "../../auth";
import { businessTimeZoneQuery } from "../../shell";
import { type PastJobState, pastJobState } from "../past-job";

export function usePastJob(businessId: string, jobId: string) {
  // The page waits for this, so it is the small read the Jobs tab already made, not the month's numbers.
  const zone = useQuery(businessTimeZoneQuery(businessId));
  const detail = useQuery({
    queryKey: ["pastJob", businessId, jobId],
    queryFn: () =>
      orRefused(
        async () =>
          valueOrThrow(await api.call(getJobDetail, { params: { jobId }, query: { businessId } }))
            .job,
      ),
  });
  const job = unlessRefused(detail.data);
  const state: PastJobState = pastJobState({
    isPending: zone.isPending || detail.isPending,
    data: zone.data ? job : undefined,
    offline: isOffline(zone.error ?? detail.error),
  });
  return {
    state,
    job,
    timeZone: zone.data,
    refetch: () => {
      void zone.refetch();
      void detail.refetch();
    },
  };
}
