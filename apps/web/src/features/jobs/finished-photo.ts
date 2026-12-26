// The photo of the finished work, picked in the browser (B321): drawn again as a small JPEG, so no
// EXIF or GPS leaves the browser and the picked file is never sent, then start, PUT and finish.
import {
  finishAttachmentUpload,
  fitLongEdge,
  isAlreadyStored,
  photoRuleFor,
  startAttachmentUpload,
  stopAfter,
  storageBuckets,
  uploadLimitMs,
} from "@jovi/shared";
import { getApi } from "../../api";
import { getWebAuth } from "../auth";
import { mayHaveSaved, PHOTO_MAYBE_SAVED } from "./close";

const KIND = "photo";
const JPEG = "image/jpeg";

export interface FinishedPhoto {
  /** Made here, so a retry goes on with the same file. */
  id: string;
  /** As picked, only to show. */
  name: string;
  file: Blob;
  sha256: string;
  /** The API has it: never sent again. */
  sent: boolean;
}

const hex = (bytes: ArrayBuffer) =>
  [...new Uint8Array(bytes)].map((byte) => byte.toString(16).padStart(2, "0")).join("");

/** The picked file at the phone's size; null when the browser can't read it (HEIC in Chrome). */
export async function preparePhoto(picked: File): Promise<FinishedPhoto | null> {
  try {
    const image = await createImageBitmap(picked);
    const { longEdge, quality } = photoRuleFor(KIND);
    const canvas = document.createElement("canvas");
    const size = fitLongEdge(image.width, image.height, longEdge);
    canvas.width = size.width;
    canvas.height = size.height;
    const pen = canvas.getContext("2d");
    if (!pen) return null;
    // A JPEG has no see-through: without this a PNG's empty parts turn black.
    pen.fillStyle = "white";
    pen.fillRect(0, 0, size.width, size.height);
    pen.drawImage(image, 0, 0, size.width, size.height);
    image.close();
    const file = await new Promise<Blob | null>((done) => canvas.toBlob(done, JPEG, quality));
    if (!file || file.type !== JPEG || file.size > storageBuckets["job-media"].maxBytes)
      return null;
    const sha256 = hex(await crypto.subtle.digest("SHA-256", await file.arrayBuffer()));
    return { id: crypto.randomUUID(), name: picked.name, file, sha256, sent: false };
  } catch {
    return null;
  }
}

/** PUTs the file to the signed link; true when Storage has it (also when it had it already). */
async function put(url: string, file: Blob): Promise<boolean> {
  try {
    return await stopAfter(uploadLimitMs(file.size), async (signal) => {
      const headers = { "Content-Type": JPEG };
      const answer = await fetch(url, { method: "PUT", headers, body: file, signal });
      if (answer.ok) return true;
      return isAlreadyStored(answer.status, await answer.text().catch(() => ""));
    });
  } catch {
    return false;
  }
}

/** Sends the photo of the job as `techId` has it; null when the API has it, else the error code. */
export async function sendPhoto(
  photo: FinishedPhoto,
  { businessId, jobId, techId }: { businessId: string; jobId: string; techId?: string },
): Promise<string | null> {
  const { sessionRun } = getWebAuth();
  const run = sessionRun.current();
  const started = await getApi().call(startAttachmentUpload, {
    body: {
      id: photo.id,
      businessId,
      jobId,
      ...(techId && { techId }),
      kind: KIND,
      mimeType: JPEG,
      sizeBytes: photo.file.size,
      sha256: photo.sha256,
    },
  });
  // Taken: an earlier PUT or finish landed but its answer was lost, so finish goes on.
  if (!started.ok && started.error.code !== "attachment_id_taken") return started.error.code;
  if (started.ok && !(await put(started.value.upload.url, photo.file))) return "upload_failed";
  // The PUT is outside getApi(): nothing goes on in the next person's name (B390).
  if (sessionRun.current() !== run) return "session_ended";
  const finished = await getApi().call(finishAttachmentUpload, {
    params: { attachmentId: photo.id },
    body: { businessId },
  });
  if (finished.ok) return null;
  // The answer was lost, not the photo: the job may show it already.
  return mayHaveSaved(finished.error.code) ? PHOTO_MAYBE_SAVED : finished.error.code;
}
