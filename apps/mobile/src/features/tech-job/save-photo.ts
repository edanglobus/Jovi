// Saves a picked job photo (B171): a new id made on the phone, shrunk and cleaned, kept, then
// put in the one action list behind what was saved before. A round sends it.
// Spec: agent-os/specs/2026-12-15-1510-photo-shrink
import { type RandomBytes, uuidv7 } from "@jovi/shared";
import { keptPhotoName, type PhotoDevice, type PhotoResult, preparePhoto } from "../photos";
import type { ActionQueue, SavedPhoto } from "./close-outbox";

export interface PhotoToSave {
  businessId: string;
  jobId: string;
  sourceUri: string;
  width: number;
  height: number;
}

/** The id is a UUIDv7 made from these random bytes (B184); tests may pass a fixed `newId`. */
type PhotoId = { randomBytes: RandomBytes } | { newId: () => string };

export async function savePhoto(
  input: PhotoToSave,
  deps: { queue: Pick<ActionQueue, "save">; device: PhotoDevice } & PhotoId,
): Promise<PhotoResult<SavedPhoto["body"]>> {
  const attachmentId = "newId" in deps ? deps.newId() : uuidv7({ randomBytes: deps.randomBytes });
  const prepared = await preparePhoto(
    {
      attachmentId,
      kind: "photo",
      sourceUri: input.sourceUri,
      width: input.width,
      height: input.height,
    },
    deps.device,
  );
  if (!prepared.ok) return prepared;
  const body: SavedPhoto["body"] = {
    businessId: input.businessId,
    jobId: input.jobId,
    attachmentId,
    kind: "photo",
    // The name only: the folder can move on an app update (keptUri builds the uri).
    fileName: keptPhotoName(attachmentId),
    mimeType: prepared.value.mimeType,
    sizeBytes: prepared.value.sizeBytes,
    sha256: prepared.value.sha256,
  };
  try {
    await deps.queue.save({
      kind: "photo",
      key: attachmentId,
      businessId: input.businessId,
      jobId: input.jobId,
      body,
    });
  } catch {
    // Not in the list: the kept file would never be sent or deleted. A failed delete only
    // takes space; reporting waits on Sentry (ADR 0005).
    await deps.device.remove(prepared.value.uri).catch(() => undefined);
    return { ok: false, error: { code: "photo_not_saved", message: "The photo was not saved" } };
  }
  return { ok: true, value: body };
}
