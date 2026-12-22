// The expo adapter of the PushDevice port (B359): expo-notifications for the permission, Android
// channels and the Expo push token, expo-device to skip simulators. Not unit tested (vitest is
// pure TS). Native modules load lazily: an app built before expo-notifications has none and gets
// unavailablePushDevice, so it keeps working.
// Spec: agent-os/specs/2026-12-22-0900-phone-push-signup
import { requireOptionalNativeModule } from "expo";
import type * as ExpoConstants from "expo-constants";
import type * as ExpoDevice from "expo-device";
import type * as ExpoNotifications from "expo-notifications";
import { Platform } from "react-native";
import type { PermissionStatus } from "./permission";
import { type PushDevice, unavailablePushDevice } from "./push-device";

function adapter(): PushDevice {
  const Notifications = require("expo-notifications") as typeof ExpoNotifications;
  const { isDevice } = require("expo-device") as typeof ExpoDevice;
  const Constants = (require("expo-constants") as typeof ExpoConstants).default;
  const importance = {
    max: Notifications.AndroidImportance.MAX,
    high: Notifications.AndroidImportance.HIGH,
    default: Notifications.AndroidImportance.DEFAULT,
  } as const;

  return {
    status: async (): Promise<PermissionStatus> =>
      (await Notifications.getPermissionsAsync()).status,
    ask: async (): Promise<PermissionStatus> =>
      (await Notifications.requestPermissionsAsync()).status,
    isRealPhone: () => isDevice,
    async setChannel(id, channel) {
      if (Platform.OS !== "android") return;
      await Notifications.setNotificationChannelAsync(id, {
        name: channel.name,
        importance: importance[channel.importance],
      });
    },
    async token() {
      const projectId = Constants.expoConfig?.extra?.eas?.projectId as string | undefined;
      return (await Notifications.getExpoPushTokenAsync({ projectId })).data;
    },
  };
}

/** The phone's PushDevice, or one that can't tell on a build without expo-notifications. */
export function expoPushDevice(): PushDevice {
  if (
    requireOptionalNativeModule("ExpoNotificationPermissionsModule") === null ||
    requireOptionalNativeModule("ExpoDevice") === null
  ) {
    return unavailablePushDevice;
  }
  return adapter();
}
