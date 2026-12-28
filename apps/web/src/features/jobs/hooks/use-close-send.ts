// Sends a close (B321): one per job at a time, the photo first, then `closeJob` with a key that stays
// while the body does, so a retry after a lost answer closes once.
import {
  type CloseBody,
  closeKey,
  closeOutcome,
  codeOf,
  type DoneClose,
  doneCloseBody,
  type JobClose,
  type SentClose,
} from "@jovi/shared";
import { useRef, useState } from "react";
import { closeTheJob } from "../api";
import type { FailedStep } from "../close";
import { type FinishedPhoto, sendPhoto } from "../finished-photo";

export type CloseSend = {
  businessId: string;
  jobId: string;
  /** Kept with the call: the job may leave the table before its answer. */
  jobTitle: string;
  close: DoneClose;
  /** The person said yes to parts above the amount. */
  confirmed: boolean;
  photo: FinishedPhoto | null;
  /** The panel's visit it was pressed in: a later one never reuses its key. */
  visit: number;
};

type Landing = {
  onPhotoSent: (id: string) => void;
  onClosed: (send: CloseSend, close: JobClose) => void;
  onFailed: (send: CloseSend, step: FailedStep) => void;
};

export function useCloseSend({ onPhotoSent, onClosed, onFailed }: Landing) {
  const last = useRef<{ visit: number; sent: SentClose } | null>(null);

  function keyFor(send: CloseSend, body: CloseBody): string {
    const before = last.current?.visit === send.visit ? last.current.sent : null;
    const sent = closeKey(before, body, () => crypto.randomUUID());
    if (send.visit >= (last.current?.visit ?? 0)) last.current = { visit: send.visit, sent };
    return sent.key;
  }

  /** The photo, then the close; the API's close when the job closed. */
  async function sendAll(send: CloseSend): Promise<FailedStep | { closed: JobClose }> {
    if (send.photo && !send.photo.sent) {
      const { businessId, jobId, close } = send;
      const code = await sendPhoto(send.photo, { businessId, jobId, techId: close.techId });
      // The job moved on, the photo did not fail: said as the close says it (B648).
      if (code === "job_tech_changed") return { step: "close", code: "illegal_status_change" };
      if (code !== null) return { step: "photo", code };
      onPhotoSent(send.photo.id);
    }
    const body: CloseBody = doneCloseBody(send.close, send.confirmed);
    const outcome = closeOutcome(await closeTheJob(send.jobId, body, keyFor(send, body)));
    switch (outcome.kind) {
      case "closed":
        return { closed: outcome.close };
      case "confirm_parts":
        return { step: "close", code: "parts_above_amount_not_confirmed" };
      case "changed":
        return { step: "close", code: "illegal_status_change" };
      case "offline":
        return { step: "close", code: "service_unavailable" };
      case "failed":
        return { step: "close", code: outcome.error.code };
    }
  }

  // Set at once, before React shows the call as waiting: two quick presses close once.
  const inFlight = useRef(new Set<string>());
  const [waiting, setWaiting] = useState<string[]>([]);
  async function run(send: CloseSend) {
    if (inFlight.current.has(send.jobId)) return;
    inFlight.current.add(send.jobId);
    setWaiting((all) => [...all, send.jobId]);
    const step = await sendAll(send).catch(
      (error: unknown): FailedStep => ({ step: "close", code: codeOf(error) }),
    );
    inFlight.current.delete(send.jobId);
    setWaiting((all) => all.filter((id) => id !== send.jobId));
    if ("closed" in step) onClosed(send, step.closed);
    else onFailed(send, step);
  }
  return { waiting, fire: (send: CloseSend) => void run(send) };
}
