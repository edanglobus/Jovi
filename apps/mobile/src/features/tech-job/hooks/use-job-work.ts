// The tech's own active job and its one next step (F3). The API keeps the legal order.
import { getJobWork, type JobWork, type MovableStatus, moveJobStatus } from "@jovi/shared";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { useState } from "react";
import { ApiFailure, api, valueOrThrow } from "../../auth";
import { afterMove, type MoveOutcome } from "../work";

export const workKey = (businessId: string, jobId: string) => ["jobWork", businessId, jobId];

export function useJobWork(businessId: string, jobId: string) {
  const queryClient = useQueryClient();
  const [moved, setMoved] = useState<MoveOutcome | null>(null);
  const work = useQuery({
    queryKey: workKey(businessId, jobId),
    queryFn: async () =>
      valueOrThrow(await api.call(getJobWork, { params: { jobId }, query: { businessId } })),
    // The address and phone leave memory as soon as the job screen closes (8.6). While it is
    // open, a 404 shows "gone" before any held data (../screen-state.ts).
    gcTime: 0,
  });

  const move = useMutation({
    mutationFn: async (to: MovableStatus) => {
      // No GPS point yet: location comes with B87.
      const step = afterMove(
        await api.call(moveJobStatus, { params: { jobId }, body: { businessId, status: to } }),
      );
      setMoved(step.outcome);
      const { job } = step;
      if (job) {
        queryClient.setQueryData<JobWork>(workKey(businessId, jobId), (old) =>
          old ? { ...old, job } : old,
        );
      }
      if (step.reread)
        await queryClient.invalidateQueries({ queryKey: workKey(businessId, jobId) });
    },
  });

  const errorCode = work.error instanceof ApiFailure ? work.error.code : null;
  return { work, errorCode, move, moved };
}
