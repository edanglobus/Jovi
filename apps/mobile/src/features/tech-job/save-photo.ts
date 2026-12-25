// Saves a picked job photo (B171): a new id made on the phone, shrunk and cleaned, kept, then
// put in the one action list behind what was saved before. A round sends it. The close photo
// (B67) keeps it at pick (`keepPhoto`) and lists it only at close (`queuePhoto`).
// Specs: agent-os/specs/2026-12-15-1510-photo-shrink, agent-os/specs/2026-12-21-0230-close-photo
import { type RandomBytes, uuidv7 } from "@jovi/shared";
import {
  keptPhotoName,
  type PhotoDevice,
  type PhotoResult,
  type PreparedPhoto,
  preparePhoto,
} from "../photos";
import type { ActionQueue, SavedPhoto } from "./close-outbox";

export interface PhotoToSave {
  businessId: string;
  jobId: string;
  sourceUri: string;
  width: number;
  height: number;
}

/** A photo shrunk and kept on the phone, not in the action list yet. */
export type KeptPhoto = PreparedPhoto & { attachmentId: string };

/** Shrinks, cleans and keeps a picked photo under a new id; nothing is listed yet. */
export async function keepPhoto(
  input: Pick<PhotoToSave, "sourceUri" | "width" | "height">,
  // The id is a UUIDv7 made from these random bytes (B184): expo-crypto in the app.
  deps: { device: PhotoDevice; randomBytes: RandomBytes },
): Promise<PhotoResult<KeptPhoto>> {
  const attachmentId = uuidv7({ randomBytes: deps.randomBytes });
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
  return { ok: true, value: { ...prepared.value, attachmentId } };
}

/** Puts a kept photo in the action list; when that fails the kept file is deleted. */
export async function queuePhoto(
  kept: Pick<KeptPhoto, "attachmentId" | "uri" | "mimeType" | "sizeBytes" | "sha256">,
  /** `techId`: whose job it was seen as; none: the person's own. */
  where: { businessId: string; jobId: string; techId?: string | undefined },
  deps: { queue: Pick<ActionQueue, "save">; device: PhotoDevice },
): Promise<PhotoResult<SavedPhoto["body"]>> {
  const body: SavedPhoto["body"] = {
    businessId: where.businessId,
    jobId: where.jobId,
    attachmentId: kept.attachmentId,
    kind: "photo",
    // The name only: the folder can move on an app update (keptUri builds the uri).
    fileName: keptPhotoName(kept.attachmentId),
    mimeType: kept.mimeType,
    sizeBytes: kept.sizeBytes,
    sha256: kept.sha256,
    ...(where.techId && { techId: where.techId }),
  };
  try {
    await deps.queue.save({
      kind: "photo",
      key: kept.attachmentId,
      businessId: where.businessId,
      jobId: where.jobId,
      body,
    });
  } catch {
    // Not in the list: the kept file would never be sent or deleted. A failed delete only
    // takes space; reporting waits on Sentry (ADR 0005).
    await deps.device.remove(kept.uri).catch(() => undefined);
    return { ok: false, error: { code: "photo_not_saved", message: "The photo was not saved" } };
  }
  return { ok: true, value: body };
}

export async function savePhoto(
  input: PhotoToSave,
  deps: { queue: Pick<ActionQueue, "save">; device: PhotoDevice; randomBytes: RandomBytes },
): Promise<PhotoResult<SavedPhoto["body"]>> {
  const kept = await keepPhoto(input, deps);
  if (!kept.ok) return kept;
  return queuePhoto(kept.value, input, deps);
}
