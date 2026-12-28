// On my way and I'm here on the person's own job, from Today (B904). No place is sent: a computer is not
// where the job is. Closing opens the job's panel.
import type { BoardJob, MovableStatus } from "@jovi/shared";
import { useMutation, useQueryClient } from "@tanstack/react-query";
import { useRef } from "react";
import { t } from "../../../i18n";
import { isNetworkFailure } from "../../ui";
import { codeOf, sendOwnStep } from "../api";

interface Step {
  businessId: string;
  job: BoardJob;
  to: MovableStatus;
}

function problemText(code: string | null): string {
  if (code === "not_found" || code === "illegal_status_change" || code === "job_tech_changed") {
    return t("dashboard.day.stepChanged");
  }
  return t(isNetworkFailure(code) ? "dashboard.day.stepOffline" : "dashboard.day.stepFailed");
}

export function useOwnStep(businessId: string | null) {
  const client = useQueryClient();
  const isBusy = useRef(false);
  const move = useMutation({
    mutationFn: ({ businessId: of, job, to }: Step) =>
      sendOwnStep(job.id, { businessId: of, status: to, techId: job.techId ?? undefined }),
    onSettled: async () => {
      isBusy.current = false;
      await Promise.all([
        client.invalidateQueries({ queryKey: ["dashboard"] }),
        client.invalidateQueries({ queryKey: ["jobs"] }),
      ]);
    },
  });
  const isHere = move.variables?.businessId === businessId;
  return {
    onStep: (job: BoardJob, to: MovableStatus) => {
      // Two presses before the answer are one.
      if (businessId === null || isBusy.current) return;
      isBusy.current = true;
      move.mutate({ businessId, job, to });
    },
    movingId: isHere && move.isPending ? move.variables.job.id : null,
    problem: isHere && move.isError ? problemText(codeOf(move.error)) : null,
  };
}
