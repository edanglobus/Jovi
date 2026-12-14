// The tech's own active job and its one next step (F3). The API keeps the legal order.
import { getJobWork, type JobWork, type MovableStatus, moveJobStatus } from "@jovi/shared";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { useState } from "react";
import { api, valueOrThrow } from "../../auth";
import { type MoveOutcome, moveOutcome } from "../work";

export const workKey = (businessId: string, jobId: string) => ["jobWork", businessId, jobId];

/** The job screen's route, for router.push or replace. */
export const jobRoute = (businessId: string, jobId: string) =>
  ({ pathname: "/job/[jobId]", params: { jobId, businessId } }) as const;

export function useJobWork(businessId: string, jobId: string) {
  const queryClient = useQueryClient();
  const [moved, setMoved] = useState<MoveOutcome | null>(null);
  const work = useQuery({
    queryKey: workKey(businessId, jobId),
    queryFn: async () =>
      valueOrThrow(await api.call(getJobWork, { params: { jobId }, query: { businessId } })),
  });

  const move = useMutation({
    mutationFn: async (to: MovableStatus) => {
      // No GPS point yet: location comes with its own row (spec shape.md).
      const result = await api.call(moveJobStatus, {
        params: { jobId },
        body: { businessId, status: to },
      });
      const outcome = moveOutcome(result);
      if (result.ok) {
        queryClient.setQueryData<JobWork>(workKey(businessId, jobId), (old) =>
          old ? { ...old, job: result.value.job } : old,
        );
      } else if (outcome.kind === "reload") {
        await queryClient.invalidateQueries({ queryKey: workKey(businessId, jobId) });
      }
      setMoved(outcome);
    },
  });

  return { work, move, moved };
}
