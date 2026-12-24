// One send of a kept photo to B170's routes (B171): start (a fresh signed link each time, the
// old one may have run out), PUT the file, finish. The phone-made id makes every retry safe.
// Spec: agent-os/specs/2026-12-15-1510-photo-shrink
import type { ApiResult, Attachment, AttachmentKind } from "@jovi/shared";
import type { PhotoDevice } from "./photo-device";

/** A kept photo as the action list holds it: its file name only, never a signed link. */
export interface PhotoToSend {
  attachmentId: string;
  businessId: string;
  jobId: string;
  kind: AttachmentKind;
  fileName: string;
  mimeType: string;
  sizeBytes: number;
  sha256: string;
  /** Whose job the photo was made for: the person signed in (B577). */
  techId?: string | undefined;
}

export interface StartPhotoBody {
  id: string;
  businessId: string;
  jobId: string;
  kind: AttachmentKind;
  mimeType: string;
  sizeBytes: number;
  sha256: string;
  techId?: string | undefined;
}

/** The two routes, as the app calls them; tests pass fakes. */
export interface PhotoSenders {
  start: (
    body: StartPhotoBody,
  ) => Promise<ApiResult<{ attachmentId: string; upload: { url: string } }>>;
  finish: (ask: {
    attachmentId: string;
    businessId: string;
  }) => Promise<ApiResult<{ attachment: Attachment }>>;
}

/**
 * `sent`: the file is finished. `wait`: try again next round. `failed`: an API refusal (the
 * caller decides: stop, wait or not sent) or a local one (`photo_not_kept`, `photo_missing`,
 * `upload_refused`).
 */
export type PhotoSendAnswer =
  | { kind: "sent" }
  | { kind: "wait" }
  | { kind: "failed"; error: { code: string; message: string } };

const failed = (error: { code: string; message: string }): PhotoSendAnswer => ({
  kind: "failed",
  error: { code: error.code, message: error.message },
});

async function finish(photo: PhotoToSend, senders: PhotoSenders): Promise<PhotoSendAnswer> {
  const done = await senders.finish({
    attachmentId: photo.attachmentId,
    businessId: photo.businessId,
  });
  if (done.ok) return { kind: "sent" };
  // Storage has no file yet: the next round uploads it again.
  if (done.error.code === "file_missing") return { kind: "wait" };
  return failed(done.error);
}

export async function sendPhoto(
  photo: PhotoToSend,
  senders: PhotoSenders,
  device: PhotoDevice,
): Promise<PhotoSendAnswer> {
  // The list is read back from storage: only the person's own kept photo is ever sent.
  const fileUri = device.keptUri(photo.fileName);
  if (fileUri === null) {
    return failed({ code: "photo_not_kept", message: "The photo is not one this phone kept" });
  }
  if (!(await device.exists(fileUri))) {
    return failed({ code: "photo_missing", message: "The photo is no longer on this phone" });
  }
  const started = await senders.start({
    id: photo.attachmentId,
    businessId: photo.businessId,
    jobId: photo.jobId,
    kind: photo.kind,
    mimeType: photo.mimeType,
    sizeBytes: photo.sizeBytes,
    sha256: photo.sha256,
    techId: photo.techId,
  });
  if (!started.ok) {
    // An earlier PUT or finish landed but its answer was lost: finish goes on.
    if (started.error.code === "attachment_id_taken") return finish(photo, senders);
    return failed(started.error);
  }
  // The link is used here only: never saved, logged or put in a reason.
  const put = await device.put(started.value.upload.url, fileUri, photo.mimeType);
  if (put.kind === "unreachable") return { kind: "wait" };
  if (put.kind === "refused") {
    return failed({ code: "upload_refused", message: `Storage refused the file (${put.status})` });
  }
  return finish(photo, senders);
}
