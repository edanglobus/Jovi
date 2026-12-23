// This build and this phone in words (B328). expo-application and expo-device load lazily: a build
// made before them has no native part, and then the version of app.json is all there is.
import { requireOptionalNativeModule } from "expo";
import type * as ExpoApplication from "expo-application";
import type * as ExpoConstants from "expo-constants";
import type * as ExpoDevice from "expo-device";

export interface AppVersion {
  version: string;
  /** The store build number; null when it can't be read. */
  build: string | null;
}

export function appVersion(): AppVersion {
  const { expoConfig } = (require("expo-constants") as typeof ExpoConstants).default;
  const version = expoConfig?.version ?? "";
  if (!requireOptionalNativeModule("ExpoApplication")) return { version, build: null };
  const app = require("expo-application") as typeof ExpoApplication;
  return { version: app.nativeApplicationVersion ?? version, build: app.nativeBuildVersion };
}

/** "iPhone 15, iOS 18.2"; empty when it can't be read. */
export function deviceName(): string {
  if (!requireOptionalNativeModule("ExpoDevice")) return "";
  const { modelName, osName, osVersion } = require("expo-device") as typeof ExpoDevice;
  const system = [osName, osVersion].filter(Boolean).join(" ");
  return [modelName, system].filter(Boolean).join(", ");
}
