// Close job (F4): sends the close and keeps its answer; with no network the close is saved on
// the phone and sent later (F15). A close photo (B67) is sent first. Rules live in
// ../close-form.ts, ../close-send.ts, ../close-outbox.ts and ../close-order.ts.
// Specs: 2026-12-14-1620-close-job-screens, 2026-12-14-2020-tech-offline, 2026-12-21-0230-close-photo
import { closeJob } from "@jovi/shared";
import { haptic } from "@jovi/ui";
import { useMutation, useQueryClient } from "@tanstack/react-query";
import { randomUUID } from "expo-crypto";
import { useEffect, useRef, useState } from "react";
import { api } from "../../auth";
import type { PhotoErrorCode } from "../../photos";
import { type CloseBody, closeKey, type SentClose } from "../close-form";
import { lostPhotoCode, sendCloseInOrder } from "../close-order";
import { type Round, type SendOutcome, waitingFor } from "../close-outbox";
import type { AddedPhoto } from "../close-photo";
import { closeOutcome } from "../close-send";
import { workKey } from "../moved-job";
import { afterClose, afterRound, useCloseOutbox } from "./use-close-outbox";

export interface CloseSend {
  body: CloseBody;
  /** The kept close photo, the first time this close is sent with it (B67). */
  photo: AddedPhoto | null;
  /** The close failed on its photo (not listed, or the build can't keep photos). */
  onPhotoLost?: (code: PhotoErrorCode) => void;
}

/** What became of a close saved on this phone, while its page is still open. */
export type SavedState = "waiting" | "sent" | "refused";

export function useCloseJob(businessId: string, jobId: string) {
  const queryClient = useQueryClient();
  const saved = useCloseOutbox();
  const [outcome, setOutcome] = useState<SendOutcome | null>(null);
  // The last close sent: the same body goes again with the same key, so it closes once.
  const sent = useRef<SentClose | null>(null);

  // A move or close that landed in the round makes the job, offers and balance read again.
  const runRound = async (run: () => Promise<Round>) => {
    const round = await run();
    afterRound(round, queryClient);
    return round;
  };

  // From the press until the answer: two presses can come before the page shows the first.
  const isSending = useRef(false);

  const mutation = useMutation({
    mutationFn: async ({ body, photo, onPhotoLost }: CloseSend) => {
      const { key } = closeKey(sent.current, body, randomUUID);
      sent.current = { key, body };
      const sendNow = (b: CloseBody, k: string) =>
        api.call(closeJob, { params: { jobId }, body: b, idempotencyKey: k });
      const outbox = saved?.outbox;
      // A move or photo of this job waits on the phone: the close goes behind it, in order (B94,
      // B67). Signed out meanwhile: nothing to save under, so the plain answer shows.
      const result = outbox
        ? await sendCloseInOrder(
            { key, businessId, jobId, body, photo },
            {
              queue: outbox,
              rounds: { run: () => runRound(outbox.rounds.run) },
              send: sendNow,
              device: outbox.device,
              jobLeft: outbox.jobLeft,
            },
          )
        : closeOutcome(await sendNow(body, key));
      const lost = lostPhotoCode(photo !== null, result);
      if (lost) onPhotoLost?.(lost);
      setOutcome(result);
      // Closed: the screens below drop the customer at once (8.6), then read again.
      if (result.kind === "closed") {
        haptic("success");
        await afterClose([{ businessId, jobId }], queryClient);
      }
      // Changed: it must read the job again.
      if (result.kind === "changed") {
        await queryClient.invalidateQueries({ queryKey: workKey(businessId, jobId) });
      }
    },
    // A throw outside the API call: what the tech typed stays, and they can try again. Reporting
    // it waits on Sentry (ADR 0005), as in new-job.
    onError: () => setOutcome({ kind: "failed", error: { code: "internal_error", message: "" } }),
    onSettled: () => {
      isSending.current = false;
    },
  });
  const send = {
    isPending: mutation.isPending,
    mutate: (close: CloseSend) => {
      if (isSending.current) return;
      isSending.current = true;
      mutation.mutate(close);
    },
  };

  // Saved now, or a close for this job already waits: the screen shows the saved card (F15),
  // and keeps it after a round sends it, so the empty form never comes back for a closed job.
  const waiting = waitingFor(saved?.items ?? [], jobId);
  const [shownSaved, setShownSaved] = useState<CloseBody | null>(null);
  const savedBody = outcome?.kind === "saved" ? sent.current?.body : waiting?.body;
  useEffect(() => {
    if (savedBody) setShownSaved(savedBody);
  }, [savedBody]);
  // It waited in the list and is gone from it: a round sent it, or the API refused it.
  const [hasWaited, setHasWaited] = useState(false);
  if (waiting && !hasWaited) setHasWaited(true);
  const isRefused = (saved?.items ?? []).some(
    (one) => one.kind === "close" && one.jobId === jobId && one.notSent !== null,
  );
  const savedState: SavedState = isRefused ? "refused" : hasWaited && !waiting ? "sent" : "waiting";
  return {
    send,
    outcome,
    savedBody: savedBody ?? shownSaved,
    savedState,
    /** Never the answer of a close on its way. */
    clearOutcome: () => {
      if (!isSending.current) setOutcome(null);
    },
  };
}
