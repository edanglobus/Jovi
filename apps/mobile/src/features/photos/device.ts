// Loads the expo adapter only when asked, so the door stays loadable in vitest (no native code).
import type { PhotoDevice } from "./photo-device";

/** The phone's PhotoDevice for one person, or null on a build without the shrinker. */
export function photoDeviceFor(userId: string): PhotoDevice | null {
  const { expoPhotoDevice } =
    require("./expo-photo-device") as typeof import("./expo-photo-device");
  return expoPhotoDevice(userId);
}
