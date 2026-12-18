// Resend from the job drawer's banner (B255): sendOffers with no techIds, one call at a time.
// Sent: every ["jobs"] query reads again. A failure's words come from offers.ts.
import { useMutation, useQueryClient } from "@tanstack/react-query";
import { useRef, useState } from "react";
import { codeOf } from "../../../api-failure";
import { resendOffers } from "../api";
import { type ResendOutcome, resendOutcome } from "../offers";

export interface ResendView {
  sending: boolean;
  /** The last failure's words, for the open job only. */
  outcome: ResendOutcome | null;
  onResend: () => void;
}

type Send = { businessId: string; jobId: string };

export function useResend(businessId: string | null, jobId: string | null): ResendView {
  const client = useQueryClient();
  const [failed, setFailed] = useState<{ jobId: string; outcome: ResendOutcome } | null>(null);
  // Set at once, before React shows the call as pending: two quick presses send one call.
  const inFlight = useRef(false);
  const resend = useMutation({
    mutationFn: (send: Send) => resendOffers(send.businessId, send.jobId),
    onSettled: () => {
      inFlight.current = false;
    },
    onSuccess: () => {
      setFailed(null);
      void client.invalidateQueries({ queryKey: ["jobs"] });
    },
    onError: (error, send) => {
      const outcome = resendOutcome(codeOf(error));
      setFailed({ jobId: send.jobId, outcome });
      if (outcome.readAgain) void client.invalidateQueries({ queryKey: ["jobs"] });
    },
  });
  return {
    sending: resend.isPending,
    outcome: failed !== null && failed.jobId === jobId ? failed.outcome : null,
    onResend: () => {
      if (businessId === null || jobId === null || inFlight.current) return;
      inFlight.current = true;
      setFailed(null);
      resend.mutate({ businessId, jobId });
    },
  };
}
