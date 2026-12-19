// A picked photo made ready to send (B171): shrunk by its kind's rule (B237), metadata removed,
// kept in the person's photo folder named by its attachment id.
// Specs: agent-os/specs/2026-12-15-1510-photo-shrink, agent-os/specs/2026-12-19-0215-receipt-photo-size
import { type AttachmentKind, attachmentBucket, storageBuckets } from "@jovi/shared";
import { cleanJpeg } from "./jpeg-clean";
import { keptPhotoName } from "./kept-folder";
import type { PhotoDevice } from "./photo-device";
import { type PhotoResult, photoFail, photoOk } from "./photo-result";
import { fitLongEdge, photoRuleFor } from "./photo-size";

export const PHOTO_MIME_TYPE = "image/jpeg";

export interface PhotoInput {
  attachmentId: string;
  /** Picks the size rule and the bucket limit. */
  kind: AttachmentKind;
  sourceUri: string;
  width: number;
  height: number;
}

export interface PreparedPhoto {
  uri: string;
  mimeType: typeof PHOTO_MIME_TYPE;
  sizeBytes: number;
  sha256: string;
  width: number;
  height: number;
}

// A cache file left behind only takes space; reporting waits on Sentry (ADR 0005).
const removeQuietly = (device: PhotoDevice, uri: string) =>
  device.remove(uri).catch(() => undefined);

export async function preparePhoto(
  input: PhotoInput,
  device: PhotoDevice,
): Promise<PhotoResult<PreparedPhoto>> {
  const rule = photoRuleFor(input.kind);
  const size = fitLongEdge(input.width, input.height, rule.longEdge);
  let shrunk: Awaited<ReturnType<PhotoDevice["shrink"]>>;
  let bytes: Uint8Array;
  try {
    shrunk = await device.shrink(input.sourceUri, size, rule.quality);
  } catch {
    return photoFail("photo_unreadable", "The photo could not be read");
  }
  try {
    bytes = await device.readBytes(shrunk.uri);
  } catch {
    await removeQuietly(device, shrunk.uri);
    return photoFail("photo_unreadable", "The photo could not be read");
  }
  // The cache file is not needed past this point, whatever the answer.
  await removeQuietly(device, shrunk.uri);
  const cleaned = cleanJpeg(bytes);
  if (!cleaned.ok) return cleaned;
  if (cleaned.value.length > storageBuckets[attachmentBucket[input.kind]].maxBytes) {
    return photoFail("photo_too_big", "The photo is too big to send");
  }
  try {
    const sha256 = await device.sha256(cleaned.value);
    const uri = await device.writeKept(keptPhotoName(input.attachmentId), cleaned.value);
    return photoOk({
      uri,
      mimeType: PHOTO_MIME_TYPE,
      sizeBytes: cleaned.value.length,
      sha256,
      width: shrunk.width,
      height: shrunk.height,
    });
  } catch {
    return photoFail("photo_not_saved", "The photo could not be saved on this phone");
  }
}
