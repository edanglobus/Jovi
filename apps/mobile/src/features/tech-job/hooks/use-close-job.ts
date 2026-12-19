// Close job (F4): sends the close and keeps its answer; with no network the close is saved on
// the phone and sent later (F15). Rules live in ../close-form.ts, ../close-send.ts and
// ../close-outbox.ts. Specs: 2026-12-14-1620-close-job-screens, 2026-12-14-2020-tech-offline
import { closeJob } from "@jovi/shared";
import { useMutation, useQueryClient } from "@tanstack/react-query";
import { randomUUID } from "expo-crypto";
import { useEffect, useRef, useState } from "react";
import { api } from "../../auth";
import { type CloseBody, closeKey, type SentClose } from "../close-form";
import { closeOrSave, pendingMove, type SendOutcome, trySave, waitingFor } from "../close-outbox";
import { closeOutcome } from "../close-send";
import { useCloseOutbox } from "./use-close-outbox";
import { workKey } from "./use-job-work";

export function useCloseJob(businessId: string, jobId: string) {
  const queryClient = useQueryClient();
  const saved = useCloseOutbox();
  const [outcome, setOutcome] = useState<SendOutcome | null>(null);
  // The last close sent: the same body goes again with the same key, so it closes once.
  const sent = useRef<SentClose | null>(null);

  const send = useMutation({
    mutationFn: async (body: CloseBody) => {
      const { key } = closeKey(sent.current, body, randomUUID);
      sent.current = { key, body };
      // A move of this job waits on the phone: the close goes behind it, in order (B94).
      if (saved && pendingMove(saved.items, jobId)) {
        const entry = { key, businessId, jobId, body, kind: "close" as const };
        // Not saved (locked keychain): the screen says offline, and what was typed stays.
        setOutcome({ kind: (await trySave(saved.outbox, entry)) ? "saved" : "offline" });
        return;
      }
      const answer = await api.call(closeJob, { params: { jobId }, body, idempotencyKey: key });
      // Signed out meanwhile: nothing to save under, so the plain answer shows.
      const result = saved
        ? await closeOrSave(answer, { key, businessId, jobId, body }, saved.outbox)
        : closeOutcome(answer);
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

  // Saved now, or a close for this job already waits: the screen shows the saved card (F15),
  // and keeps it after a round sends it, so the empty form never comes back for a closed job.
  const waiting = waitingFor(saved?.items ?? [], jobId);
  const [shownSaved, setShownSaved] = useState<CloseBody | null>(null);
  const savedBody = outcome?.kind === "saved" ? sent.current?.body : waiting?.body;
  useEffect(() => {
    if (savedBody) setShownSaved(savedBody);
  }, [savedBody]);
  return {
    send,
    outcome,
    savedBody: savedBody ?? shownSaved,
    clearOutcome: () => setOutcome(null),
  };
}
