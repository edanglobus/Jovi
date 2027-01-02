// The job that waits for the first yes (B1035): who still has it, who said no, and who took it.
import { getJobDetail } from "@jovi/shared";
import { useQuery } from "@tanstack/react-query";
import { api, valueOrThrow } from "../../auth";
import { useAppActive } from "../../shell";
import type { AskedJob } from "./use-asked";

/** A yes is on the page in moments; the push comes too. */
const AGAIN_MS = 5000;

export function useAskedJob(businessId: string, { jobId, techIds }: AskedJob) {
  const isActive = useAppActive();
  const { data } = useQuery({
    queryKey: ["newJob", "asked", businessId, jobId],
    staleTime: 0,
    gcTime: 0,
    refetchInterval: isActive ? AGAIN_MS : false,
    queryFn: async () => {
      const input = { params: { jobId }, query: { businessId } };
      const { job } = valueOrThrow(await api.call(getJobDetail, input));
      return { job, askedCount: techIds.length };
    },
  });
  // Read before the last ask: who was asked since is not in it yet.
  return { job: data?.job ?? null, isOld: data !== undefined && data.askedCount < techIds.length };
}
