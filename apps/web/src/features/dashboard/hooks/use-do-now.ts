// Do it now on Today (B764): the job whose check is open, one call at a time, then Today, Jobs and the
// calendar read again. Nothing is kept to send later: "now" would be wrong by then.
import { type DoNowProblem, doNowProblem } from "@jovi/shared";
import { useMutation, useQueryClient } from "@tanstack/react-query";
import { useState } from "react";
import { codeOf, sendDoNow } from "../api";
import type { NowJob } from "../today";

export function useDoNow(businessId: string | null) {
  const client = useQueryClient();
  const [open, setOpen] = useState<{ job: NowJob; businessId: string } | null>(null);
  const [problem, setProblem] = useState<DoNowProblem | null>(null);
  // Another business, or no board to show: closed for good.
  const shown = open?.businessId === businessId ? open : null;
  if (open && !shown) setOpen(null);

  const readAgain = () => {
    void client.invalidateQueries({ queryKey: ["dashboard"] });
    void client.invalidateQueries({ queryKey: ["jobs"] });
  };
  const send = useMutation({
    mutationFn: ({ job, allowOverlap }: { job: NowJob; allowOverlap: boolean }) =>
      sendDoNow(job.id, { businessId: open?.businessId ?? "", techId: job.techId, allowOverlap }),
    onSuccess: () => {
      setOpen(null);
      readAgain();
    },
    onError: (error) => {
      const next = doNowProblem(codeOf(error));
      setProblem(next);
      // A lost answer may have worked too.
      if (next !== "busy") readAgain();
    },
  });

  return {
    job: shown?.job ?? null,
    problem,
    isSending: send.isPending,
    onOpen: (job: NowJob) => {
      if (businessId === null) return;
      setProblem(null);
      setOpen({ job, businessId });
    },
    /** Not while it is sent: the answer could be a change nobody sees. */
    onClose: () => {
      if (!send.isPending) setOpen(null);
    },
    onSend: () => {
      if (shown && !send.isPending) {
        send.mutate({ job: shown.job, allowOverlap: problem === "busy" });
      }
    },
  };
}

export type DoNow = ReturnType<typeof useDoNow>;
