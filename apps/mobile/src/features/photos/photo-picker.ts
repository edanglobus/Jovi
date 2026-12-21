// The phone's camera and photo list (B67), behind a port so tests pass a fake. The expo adapter
// is in expo-photo-picker.ts. Spec: agent-os/specs/2026-12-21-0230-close-photo
import type { PhotoSize } from "./photo-size";

/** What a pick answered: a photo to prepare, the tech closed the picker, or access refused. */
export type PickAnswer =
  | ({ kind: "picked"; uri: string } & PhotoSize)
  | { kind: "canceled" }
  | { kind: "no_permission" };

export interface PhotoPicker {
  /** Opens the camera for one photo. */
  take(): Promise<PickAnswer>;
  /** Opens the photo list for one photo. */
  choose(): Promise<PickAnswer>;
  /** Deletes the copy a pick answered with (it may hold GPS data); never any other file. */
  discard(uri: string): Promise<void>;
}
