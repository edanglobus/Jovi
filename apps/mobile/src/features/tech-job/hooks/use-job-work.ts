// The tech's own active job and its one next step (F3). The API keeps the legal order.
import {
  getJobWork,
  type JobWork,
  type MovableStatus,
  moveJobStatus,
  type StatusPoint,
} from "@jovi/shared";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { useState } from "react";
import { Linking } from "react-native";
import { ApiFailure, api, valueOrThrow } from "../../auth";
import { answerDenied, answerExplainer, type MovePlan, moveBody, planMove } from "../status-point";
import { afterMove, type MoveOutcome } from "../work";
import { phoneLocation } from "./phone-location";

/** A location view shown in place of the job, and the move it waits for. */
export type LocationView = { kind: "explainer" | "denied"; to: MovableStatus } | null;

export const workKey = (businessId: string, jobId: string) => ["jobWork", businessId, jobId];

export function useJobWork(businessId: string, jobId: string) {
  const queryClient = useQueryClient();
  const [moved, setMoved] = useState<MoveOutcome | null>(null);
  const [locationView, setLocationView] = useState<LocationView>(null);
  const [reading, setReading] = useState(false);
  const work = useQuery({
    queryKey: workKey(businessId, jobId),
    queryFn: async () =>
      valueOrThrow(await api.call(getJobWork, { params: { jobId }, query: { businessId } })),
    // The address and phone leave memory as soon as the job screen closes (8.6). While it is
    // open, a 404 shows "gone" before any held data (../screen-state.ts).
    gcTime: 0,
  });

  const move = useMutation({
    // The point is read before the move and kept nowhere else (F3, 8.6).
    mutationFn: async ({ to, location }: { to: MovableStatus; location?: StatusPoint }) => {
      const step = afterMove(
        await api.call(moveJobStatus, {
          params: { jobId },
          body: moveBody(businessId, to, location),
        }),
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

  const follow = (to: MovableStatus, plan: MovePlan) => {
    setLocationView(
      plan.kind === "explainer" || plan.kind === "denied" ? { kind: plan.kind, to } : null,
    );
    if (plan.kind === "send") move.mutate({ to, location: plan.location });
  };
  // Reading the phone can take up to 5 s: the button shows busy meanwhile.
  const withReading = async (to: MovableStatus, next: () => Promise<MovePlan>) => {
    setReading(true);
    try {
      follow(to, await next());
    } finally {
      setReading(false);
    }
  };
  const location = {
    view: locationView,
    explainer: (answer: "continue" | "not_now") => {
      if (locationView)
        void withReading(locationView.to, () => answerExplainer(answer, phoneLocation));
    },
    denied: (answer: "continue_without" | "open_settings") => {
      if (!locationView) return;
      follow(
        locationView.to,
        answerDenied(answer, () => void Linking.openSettings()),
      );
    },
  };

  const errorCode = work.error instanceof ApiFailure ? work.error.code : null;
  return {
    work,
    errorCode,
    moveTo: (to: MovableStatus) => void withReading(to, () => planMove(to, phoneLocation)),
    moving: reading || move.isPending,
    moved,
    location,
  };
}
