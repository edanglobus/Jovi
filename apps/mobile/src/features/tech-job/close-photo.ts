// The photo step of Check and close (B67, design 251:8834, 251:8904, 251:8965): one optional
// photo of the finished work, shrunk and kept on the phone at pick, listed only at close
// (close-order.ts), so Change and Remove never leave a second photo on the server.
// Spec: agent-os/specs/2026-12-21-0230-close-photo
import type { RandomBytes } from "@jovi/shared";
import { t } from "../../i18n";
import type { PhotoDevice, PhotoErrorCode, PhotoPicker } from "../photos";
import type { PreviewView } from "./close-preview";
import type { CloseMode } from "./routes";
import { type KeptPhoto, keepPhoto } from "./save-photo";

export type AddedPhoto = { kind: "added" } & Pick<
  KeptPhoto,
  "uri" | "attachmentId" | "sizeBytes" | "sha256" | "mimeType"
>;

export type ClosePhotoState =
  | { kind: "none" }
  /** Shrinking and keeping a picked photo. */
  | { kind: "working" }
  | AddedPhoto
  | { kind: "failed"; code: PhotoErrorCode };

export const noPhoto: ClosePhotoState = { kind: "none" };

export type PhotoSource = "take" | "choose";
export type SheetRow = PhotoSource | "remove";

/** Only "Customer canceled" closes have no photo (roadmap: later). */
export const hasPhotoRow = (mode: CloseMode): boolean => mode === "done";

/** The Add a photo sheet: Remove only once a photo was added (Change). */
export const sheetRows = (state: ClosePhotoState): SheetRow[] =>
  state.kind === "added" ? ["take", "choose", "remove"] : ["take", "choose"];

/** Size in KB of 1024 bytes, rounded, at least 1. */
const kb = (sizeBytes: number) => Math.max(1, Math.round(sizeBytes / 1024));

/** The Photo added card's second line. */
export const photoLine = (sizeBytes: number, offline: boolean): string =>
  t(offline ? "close.photo.waits" : "close.photo.tapToSee", { size: kb(sizeBytes) });

/** The offline note above the button, only with a photo (the app has no NetInfo yet). */
export const showOfflineNote = (state: ClosePhotoState, preview: PreviewView): boolean =>
  state.kind === "added" && preview.kind === "offline";

// A kept file left behind only takes space; reporting waits on Sentry (ADR 0005).
const dropKept = async (state: ClosePhotoState, device: PhotoDevice | null) => {
  if (state.kind === "added" && device) await device.remove(state.uri).catch(() => undefined);
};

const failed = (code: PhotoErrorCode): ClosePhotoState => ({ kind: "failed", code });

/**
 * The tech picks a photo: canceled leaves the step as it was; otherwise the old kept photo goes
 * and the new one is shrunk and kept, or the step shows why not.
 */
export async function pickClosePhoto(
  state: ClosePhotoState,
  from: PhotoSource,
  deps: { picker: PhotoPicker | null; device: PhotoDevice | null; randomBytes: RandomBytes },
): Promise<ClosePhotoState> {
  const { picker, device } = deps;
  // A build without the picker or the shrinker: a raw photo is never sent.
  if (!picker || !device) return failed("photo_needs_update");
  let answer: Awaited<ReturnType<PhotoPicker["take"]>>;
  try {
    answer = await (from === "take" ? picker.take() : picker.choose());
  } catch {
    // The camera or photo list failed (not a cancel): the tech sees it and can try again.
    await dropKept(state, device);
    return failed("photo_unreadable");
  }
  if (answer.kind === "canceled") return state;
  if (answer.kind === "no_permission") {
    await dropKept(state, device);
    return failed("photo_no_permission");
  }
  const kept = await keepPhoto(
    { sourceUri: answer.uri, width: answer.width, height: answer.height },
    { device, randomBytes: deps.randomBytes },
  );
  // The picker's copy is the raw photo, maybe with GPS data: only the cleaned one stays.
  await picker.discard(answer.uri).catch(() => undefined);
  await dropKept(state, device);
  if (!kept.ok) return failed(kept.error.code);
  const { uri, attachmentId, sizeBytes, sha256, mimeType } = kept.value;
  return { kind: "added", uri, attachmentId, sizeBytes, sha256, mimeType };
}

/** Remove photo: the kept file goes and the step shows Add a photo again. */
export async function removeClosePhoto(
  state: ClosePhotoState,
  device: PhotoDevice | null,
): Promise<ClosePhotoState> {
  await dropKept(state, device);
  return noPhoto;
}

/** The tech leaves the close screen without closing: the kept file goes. */
export async function leaveClosePhoto(
  state: ClosePhotoState,
  device: PhotoDevice | null,
): Promise<void> {
  await dropKept(state, device);
}
