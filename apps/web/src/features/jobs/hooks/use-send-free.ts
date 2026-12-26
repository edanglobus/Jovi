// "Send to 2 free techs" in the job panel's footer (B374): sendOffers with the free techs' ids, one
// call per job at a time, then every ["jobs"] query reads again. A 400 leaves the refused techs out
// of the next send; no answer shows Try again (the same call). Who is free comes from assign.ts.
// A send that fails once its job's panel is closed is kept in `late`, for the page, as an assign is.
import type { ApiResult, JobListItem } from "@jovi/shared";
import { useMutation, useQueryClient } from "@tanstack/react-query";
import { useEffect, useRef, useState } from "react";
import { useActionKeys } from "../../ui";
import { resendTo } from "../api";
import { jobTitle } from "../jobs";
import { lateSendFailure, sendOutcome } from "../offers";
import { refusedTechIds } from "../resend";
import { type LateFailure, useLateFailures } from "./use-late-failures";

export interface SendFreeView {
  /** Techs the API refused in this send: not counted, not sent again. */
  refused: readonly string[];
  sending: boolean;
  /** Why it was not sent; Try again only when no answer came. */
  failure: { message: string; onRetry?: () => void } | null;
  /** Sends that failed after their panel closed: one per job, newest first. */
  late: LateFailure[];
  onSend: (techIds: string[]) => void;
}

type Send = {
  businessId: string;
  jobId: string;
  /** Kept with the call: the job may leave the table before its answer. */
  jobTitle: string;
  techIds: string[];
  /** The opening of the panel it was sent from. */
  opened: number;
};

/** What one Idempotency-Key stands for (B698): these techs, from one opening of the panel. */
const wish = ({ jobId, techIds, opened }: Send) => [jobId, opened, techIds.toSorted()];

/** `job` is the one the panel is open on. */
export function useSendFree(
  businessId: string | null,
  job: Pick<JobListItem, "id" | "number" | "jobType"> | null,
): SendFreeView {
  const client = useQueryClient();
  const jobId = job?.id ?? null;
  const [refused, setRefused] = useState<string[]>([]);
  const [failed, setFailed] = useState<{ code: string | null; send: Send } | null>(null);
  const [waiting, setWaiting] = useState<string[]>([]);
  const { late, add: addLate, drop: dropLate } = useLateFailures<Send>(businessId, jobId);

  // Another job, or none, starts clean, set during render so B never shows A's failure.
  const [shownJob, setShownJob] = useState(jobId);
  if (shownJob !== jobId) {
    setShownJob(jobId);
    setRefused([]);
    setFailed(null);
  }
  const openJob = useRef<string | null>(null);
  const opened = useRef(0);
  const keys = useActionKeys();
  useEffect(() => {
    openJob.current = jobId;
    opened.current += 1;
  }, [jobId]);

  const readAgain = () => void client.invalidateQueries({ queryKey: ["jobs"] });
  const settled = (result: ApiResult<unknown>, send: Send) => {
    if (result.ok) {
      readAgain();
      return;
    }
    const { code, details } = result.error;
    if (send.jobId !== openJob.current) {
      addLate({ code, send });
      readAgain();
      return;
    }
    const ids = code === "validation_failed" ? refusedTechIds(details, send.techIds) : [];
    if (ids.length > 0) {
      setRefused((all) => [...all, ...ids]);
      return;
    }
    setFailed({ code, send });
    if (sendOutcome(code).readAgain) readAgain();
  };

  // Set at once, before React shows the call as waiting: two quick presses send one call.
  const inFlight = useRef(new Set<string>());
  const offer = useMutation({
    mutationFn: async (send: Send) => {
      const key = keys.keyFor(wish(send));
      const result = await resendTo(send.businessId, send.jobId, send.techIds, key);
      if (result.ok) keys.done(wish(send));
      return result;
    },
    onSettled: (_result, _error, send) => {
      inFlight.current.delete(send.jobId);
      setWaiting((all) => all.filter((id) => id !== send.jobId));
    },
    onSuccess: settled,
  });
  const fire = (send: Send) => {
    if (inFlight.current.has(send.jobId)) return;
    inFlight.current.add(send.jobId);
    setWaiting((all) => [...all, send.jobId]);
    setFailed(null);
    offer.mutate(send);
  };

  const outcome = failed && sendOutcome(failed.code);
  return {
    refused,
    sending: jobId !== null && waiting.includes(jobId),
    failure: outcome && {
      message: outcome.message,
      ...(outcome.tryAgain && { onRetry: () => fire(failed.send) }),
    },
    late: late.map(({ code, send }) => ({
      jobId: send.jobId,
      ...lateSendFailure(send.jobTitle, code),
      onClose: () => dropLate(send.jobId),
    })),
    onSend: (techIds) => {
      if (businessId === null || job === null || techIds.length === 0) return;
      fire({ businessId, jobId: job.id, jobTitle: jobTitle(job), techIds, opened: opened.current });
    },
  };
}
