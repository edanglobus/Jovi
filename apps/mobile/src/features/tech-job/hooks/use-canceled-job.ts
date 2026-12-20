// The tech's own job the owner canceled (B244). Asked only after the work call answered
// not_found; a 404 or any failure here shows the old "no longer yours" message.
import { getCanceledJob } from "@jovi/shared";
import { skipToken, useQuery } from "@tanstack/react-query";
import { api } from "../../auth";
import { type CanceledOutcome, canceledOutcome } from "../canceled";

export function useCanceledJob(ask: { businessId: string; jobId: string } | null): {
  isPending: boolean;
  outcome: CanceledOutcome | undefined;
} {
  const read = useQuery({
    queryKey: ["canceledJob", ask?.businessId, ask?.jobId],
    queryFn: ask
      ? async () =>
          canceledOutcome(
            await api.call(getCanceledJob, {
              params: { jobId: ask.jobId },
              query: { businessId: ask.businessId },
            }),
          )
      : skipToken,
    gcTime: 0,
  });
  return { isPending: ask !== null && read.isPending, outcome: read.data };
}
