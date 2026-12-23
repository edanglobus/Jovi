// "Send to 2 free techs" in the job panel's footer (B374): sendOffers with the free techs' ids, one
// call per job at a time, then every ["jobs"] query reads again. A 400 leaves the refused techs out
// of the next send; no answer shows Try again (the same call). Who is free comes from assign.ts.
import type { ApiResult } from "@jovi/shared";
import { useMutation, useQueryClient } from "@tanstack/react-query";
import { useEffect, useRef, useState } from "react";
import { resendTo } from "../api";
import { sendOutcome } from "../offers";
import { refusedTechIds } from "../resend";

export interface SendFreeView {
  /** Techs the API refused in this send: not counted, not sent again. */
  refused: readonly string[];
  sending: boolean;
  /** Why it was not sent; Try again only when no answer came. */
  failure: { message: string; onRetry?: () => void } | null;
  onSend: (techIds: string[]) => void;
}

type Send = { businessId: string; jobId: string; techIds: string[] };

export function useSendFree(businessId: string | null, jobId: string | null): SendFreeView {
  const client = useQueryClient();
  const [refused, setRefused] = useState<string[]>([]);
  const [failed, setFailed] = useState<{ code: string | null; send: Send } | null>(null);
  const [waiting, setWaiting] = useState<string[]>([]);

  // Another job, or none, starts clean, set during render so B never shows A's failure.
  const [shownJob, setShownJob] = useState(jobId);
  if (shownJob !== jobId) {
    setShownJob(jobId);
    setRefused([]);
    setFailed(null);
  }
  const openJob = useRef<string | null>(null);
  useEffect(() => {
    openJob.current = jobId;
  }, [jobId]);

  const readAgain = () => void client.invalidateQueries({ queryKey: ["jobs"] });
  const settled = (result: ApiResult<unknown>, send: Send) => {
    if (result.ok || send.jobId !== openJob.current) {
      readAgain();
      return;
    }
    const { code, details } = result.error;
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
    mutationFn: (send: Send) => resendTo(send.businessId, send.jobId, send.techIds),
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
    onSend: (techIds) => {
      if (businessId === null || jobId === null || techIds.length === 0) return;
      fire({ businessId, jobId, techIds });
    },
  };
}
