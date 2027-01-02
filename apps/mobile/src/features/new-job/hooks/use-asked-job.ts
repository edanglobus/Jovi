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
    // With how many were asked: after one more ask, what was read before it is old.
    queryKey: ["newJob", "asked", businessId, jobId, techIds.length],
    staleTime: 0,
    gcTime: 0,
    refetchInterval: isActive ? AGAIN_MS : false,
    queryFn: async () => {
      const input = { params: { jobId }, query: { businessId } };
      return valueOrThrow(await api.call(getJobDetail, input)).job;
    },
  });
  return data ?? null;
}
