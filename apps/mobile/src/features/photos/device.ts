// Loads the expo adapter only when asked, so the door stays loadable in vitest (no native code).
import type { PhotoDevice } from "./photo-device";
import type { PhotoPicker } from "./photo-picker";

/** The phone's PhotoDevice for one person, or null on a build without the shrinker. */
export function photoDeviceFor(userId: string): PhotoDevice | null {
  const { expoPhotoDevice } =
    require("./expo-photo-device") as typeof import("./expo-photo-device");
  return expoPhotoDevice(userId);
}

/** The phone's PhotoPicker, or null on a build without the image picker (B67). */
export function photoPickerFor(): PhotoPicker | null {
  const { expoPhotoPicker } =
    require("./expo-photo-picker") as typeof import("./expo-photo-picker");
  return expoPhotoPicker();
}

/** Removes every photo kept for one person: their account was deleted (B324). */
export async function removeKeptPhotos(userId: string): Promise<void> {
  const { removeKeptFolder } =
    require("./expo-photo-device") as typeof import("./expo-photo-device");
  await removeKeptFolder(userId);
}
