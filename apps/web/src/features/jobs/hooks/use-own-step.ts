// On my way and I'm here on the person's own job, from Today (B904) and from its panel (B905). No place is sent: a computer is not
// where the job is. Closing opens the job's panel.
import { codeOf, doublePress, type JobDetail, type MovableStatus } from "@jovi/shared";
import { useMutation, useQueryClient } from "@tanstack/react-query";
import { useRef, useState } from "react";
import { t } from "../../../i18n";
import { isNetworkFailure } from "../../ui";
import { sendOwnStep } from "../api";

type OwnJob = Pick<JobDetail, "id" | "techId">;

interface Step {
  businessId: string;
  job: OwnJob;
  to: MovableStatus;
}

function problemText(code: string | null): string {
  if (code === "not_found" || code === "illegal_status_change" || code === "job_tech_changed") {
    return t("dashboard.day.stepChanged");
  }
  return t(isNetworkFailure(code) ? "dashboard.day.stepOffline" : "dashboard.day.stepFailed");
}

export type OwnStepView = ReturnType<typeof useOwnStep>;

export function useOwnStep(businessId: string | null) {
  const client = useQueryClient();
  const isBusy = useRef(false);
  const [presses] = useState(doublePress);
  const move = useMutation({
    mutationFn: ({ businessId: of, job, to }: Step) =>
      sendOwnStep(job.id, { businessId: of, status: to, techId: job.techId ?? undefined }),
    onSettled: async (_, problem, { job }) => {
      isBusy.current = false;
      if (!problem) presses.stepDone(job.id);
      await Promise.all([
        client.invalidateQueries({ queryKey: ["dashboard"] }),
        client.invalidateQueries({ queryKey: ["jobs"] }),
      ]);
      // Again: the button may have got its next words only now.
      if (!problem) presses.stepDone(job.id);
    },
  });
  const isHere = move.variables?.businessId === businessId;
  return {
    onStep: (job: OwnJob, to: MovableStatus) => {
      // Two presses before the answer are one.
      if (businessId === null || isBusy.current || presses.isSecond(job.id)) return;
      isBusy.current = true;
      move.mutate({ businessId, job, to });
    },
    /** The job it was about: its problem shows only there. */
    jobId: isHere ? (move.variables?.job.id ?? null) : null,
    /** What was pressed: a job that has moved on since has no problem any more. */
    to: isHere ? (move.variables?.to ?? null) : null,
    movingId: isHere && move.isPending ? move.variables.job.id : null,
    problem: isHere && move.isError ? problemText(codeOf(move.error)) : null,
  };
}
