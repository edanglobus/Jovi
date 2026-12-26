// The expo adapter of the PushDevice port (B359): expo-notifications for the permission, Android
// channels, the Expo push token and the push buttons (B361), expo-device to skip simulators. Not
// unit tested (vitest is pure TS). Native modules load lazily: an app built before
// expo-notifications has none and gets unavailablePushDevice, so it keeps working.
// Spec: agent-os/specs/2026-12-22-0900-phone-push-signup
import { requireOptionalNativeModule } from "expo";
import type * as ExpoConstants from "expo-constants";
import type * as ExpoDevice from "expo-device";
import type * as ExpoNotifications from "expo-notifications";
import { Platform } from "react-native";
import { type PermissionStatus, statusOf } from "./permission";
import { PUSH_TAP, type PushDevice, unavailablePushDevice } from "./push-device";
import { cappedThen } from "./step-cap";

/** Short, so the unregister still fits in the 3 s of a sign out. */
const AUTO_OFF_TIMEOUT_MS = 1000;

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
      statusOf(await Notifications.getPermissionsAsync(), Platform.OS),
    ask: async (): Promise<PermissionStatus> =>
      statusOf(await Notifications.requestPermissionsAsync(), Platform.OS),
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
    async stopDelivery() {
      // token() turned this on; left on, a new device token goes to Expo and delivery is back.
      await cappedThen(
        () => Notifications.setAutoServerRegistrationEnabledAsync(false),
        AUTO_OFF_TIMEOUT_MS,
        () => Notifications.unregisterForNotificationsAsync(),
      );
    },
    async setButtons(category, buttons) {
      await Notifications.setNotificationCategoryAsync(
        category,
        buttons.map(({ id, label, opensApp, needsUnlock }) => ({
          identifier: id,
          buttonTitle: label,
          options: { opensAppToForeground: opensApp, isAuthenticationRequired: needsUnlock },
        })),
      );
    },
    onResponse(listener) {
      const read = ({ actionIdentifier, notification }: ExpoNotifications.NotificationResponse) =>
        listener({
          id: notification.request.identifier,
          action:
            actionIdentifier === Notifications.DEFAULT_ACTION_IDENTIFIER
              ? PUSH_TAP
              : actionIdentifier,
          data: notification.request.content.data,
        });
      const subscription = Notifications.addNotificationResponseReceivedListener(read);
      // The press that started the app came before this listener: the phone keeps it.
      const kept = Notifications.getLastNotificationResponse();
      if (kept) read(kept);
      return () => subscription.remove();
    },
    clearResponse: async () => Notifications.clearLastNotificationResponse(),
    dismiss: (id) => Notifications.dismissNotificationAsync(id),
    showInFront(decide) {
      Notifications.setNotificationHandler({
        handleNotification: async ({ request }) => {
          const show = decide(request.content.data);
          return {
            shouldShowBanner: show,
            shouldShowList: show,
            shouldPlaySound: show,
            // The app keeps no unread count for its icon.
            shouldSetBadge: false,
          };
        },
      });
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
