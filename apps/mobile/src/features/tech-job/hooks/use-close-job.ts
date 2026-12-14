// Close job (F4): sends the close and keeps its answer. Rules live in ../close-form.ts and
// ../close-send.ts; this wires them to React. Spec: 2026-12-14-1620-close-job-screens
import { closeJob } from "@jovi/shared";
import { useMutation, useQueryClient } from "@tanstack/react-query";
import { randomUUID } from "expo-crypto";
import { useRef, useState } from "react";
import { api } from "../../auth";
import { type CloseBody, closeKey, type SentClose } from "../close-form";
import { type CloseOutcome, closeOutcome } from "../close-send";
import { workKey } from "./use-job-work";

export function useCloseJob(businessId: string, jobId: string) {
  const queryClient = useQueryClient();
  const [outcome, setOutcome] = useState<CloseOutcome | null>(null);
  // The last close sent: the same body goes again with the same key, so it closes once.
  const sent = useRef<SentClose | null>(null);

  const send = useMutation({
    mutationFn: async (body: CloseBody) => {
      sent.current = closeKey(sent.current, body, randomUUID);
      const result = closeOutcome(
        await api.call(closeJob, {
          params: { jobId },
          body,
          idempotencyKey: sent.current.key,
        }),
      );
      setOutcome(result);
      // Closed or changed: the job screen below must read the job again (gone once closed).
      if (result.kind === "closed" || result.kind === "changed") {
        await queryClient.invalidateQueries({ queryKey: workKey(businessId, jobId) });
      }
    },
    // A throw outside the API call: what the tech typed stays, and they can try again. Reporting
    // it waits on Sentry (ADR 0005), as in new-job.
    onError: () => setOutcome({ kind: "failed", error: { code: "internal_error", message: "" } }),
  });

  return { send, outcome, clearOutcome: () => setOutcome(null) };
}
