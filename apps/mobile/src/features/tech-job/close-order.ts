// Sends a close in order with its photo (B67): B170 takes files only while the job is active, so
// the photo goes into the list first and one round is awaited; the close follows only when no
// move or photo of the job still waits, else it is saved behind them (F15).
// Spec: agent-os/specs/2026-12-21-0230-close-photo
import type { ApiResult, JobClose } from "@jovi/shared";
import { type PhotoDevice, type PhotoErrorCode, photoErrorCodes } from "../photos";
import type { CloseBody } from "./close-form";
import {
  type ActionQueue,
  closeOrSave,
  type createActionRounds,
  type JobLeft,
  pendingMove,
  pendingPhoto,
  type SendOutcome,
  trySave,
} from "./close-outbox";
import type { AddedPhoto } from "./close-photo";
import { queuePhoto } from "./save-photo";

export interface CloseToSend {
  key: string;
  businessId: string;
  jobId: string;
  body: CloseBody;
  /** The kept photo, the first time this close is sent with it; null otherwise. */
  photo: AddedPhoto | null;
}

export interface CloseOrderDeps {
  queue: Pick<ActionQueue, "save" | "list" | "snapshot">;
  rounds: Pick<ReturnType<typeof createActionRounds>, "run">;
  /** The direct send of the close (api.call with the close key). */
  send: (body: CloseBody, key: string) => Promise<ApiResult<{ close: JobClose }>>;
  device: PhotoDevice | null;
  jobLeft?: JobLeft;
}

export async function sendCloseInOrder(
  close: CloseToSend,
  deps: CloseOrderDeps,
): Promise<SendOutcome> {
  const { key, businessId, jobId, body, photo } = close;
  if (photo) {
    const { device } = deps;
    if (!device) {
      const message = "This build can't keep photos";
      return { kind: "failed", error: { code: "photo_needs_update", message } };
    }
    const listed = await queuePhoto(
      photo,
      { businessId, jobId, techId: body.techId },
      { queue: deps.queue, device },
    );
    if (!listed.ok) return { kind: "failed", error: listed.error };
    await deps.rounds.run();
  }
  // A read that fails (locked keychain) counts the list as last loaded.
  const items = await deps.queue.list().catch(() => deps.queue.snapshot());
  if (pendingMove(items, jobId) || pendingPhoto(items, jobId)) {
    // Not saved (locked keychain): the screen says offline, and what was typed stays.
    const saved = await trySave(deps.queue, { key, businessId, jobId, body, kind: "close" });
    return { kind: saved ? "saved" : "offline" };
  }
  const answer = await deps.send(body, key);
  if (answer.ok) await deps.jobLeft?.(businessId, jobId);
  return closeOrSave(answer, { key, businessId, jobId, body }, deps.queue);
}

/** The photo code the step shows after a close sent with a photo failed on it; null otherwise. */
export function lostPhotoCode(sentPhoto: boolean, outcome: SendOutcome): PhotoErrorCode | null {
  if (!sentPhoto || outcome.kind !== "failed") return null;
  const { code } = outcome.error;
  return (photoErrorCodes as readonly string[]).includes(code) ? (code as PhotoErrorCode) : null;
}
