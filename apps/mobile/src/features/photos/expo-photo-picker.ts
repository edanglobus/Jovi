// The expo adapter of the PhotoPicker port (B67): expo-image-picker, one image, no editing. The
// raw photo is only read here: preparePhoto shrinks it and removes its metadata before it is kept.
// Not unit tested (vitest is pure TS), like expo-photo-device. Loaded lazily: an app built before
// expo-image-picker has no native module and must not crash.
import { requireOptionalNativeModule } from "expo";
import type * as ExpoImagePicker from "expo-image-picker";
import type { PhotoPicker, PickAnswer } from "./photo-picker";

function adapter(): PhotoPicker {
  const ImagePicker = require("expo-image-picker") as typeof ExpoImagePicker;
  const options: ExpoImagePicker.ImagePickerOptions = {
    mediaTypes: ["images"],
    allowsMultipleSelection: false,
    exif: false,
    quality: 1,
  };
  const answerOf = (result: ExpoImagePicker.ImagePickerResult): PickAnswer => {
    const asset = result.canceled ? undefined : result.assets[0];
    if (!asset) return { kind: "canceled" };
    return { kind: "picked", uri: asset.uri, width: asset.width, height: asset.height };
  };
  return {
    async take() {
      const access = await ImagePicker.requestCameraPermissionsAsync();
      if (!access.granted) return { kind: "no_permission" };
      return answerOf(await ImagePicker.launchCameraAsync(options));
    },
    async choose() {
      const access = await ImagePicker.requestMediaLibraryPermissionsAsync();
      if (!access.granted) return { kind: "no_permission" };
      return answerOf(await ImagePicker.launchImageLibraryAsync(options));
    },
  };
}

/** The phone's PhotoPicker, or null on a build without expo-image-picker. */
export function expoPhotoPicker(): PhotoPicker | null {
  if (requireOptionalNativeModule("ExponentImagePicker") === null) return null;
  return adapter();
}
