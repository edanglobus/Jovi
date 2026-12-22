// The phone's notification permission, read again each time a screen shows (the person may
// change it in the phone's settings and come back).
import { useFocusEffect } from "expo-router";
import { useCallback, useState } from "react";
import { expoPushDevice } from "../expo-push-device";
import { type PermissionStatus, readPermission } from "../permission";

/** The phone's push side (B359): the explainer and banner read and ask it, sign-up saves its token. */
export const pushDevice = expoPushDevice();
export const phonePermission = pushDevice;

export function usePhonePermission(): PermissionStatus {
  const [status, setStatus] = useState<PermissionStatus>("unavailable");
  useFocusEffect(
    useCallback(() => {
      let live = true;
      void readPermission(phonePermission).then((next) => {
        if (live) setStatus(next);
      });
      return () => {
        live = false;
      };
    }, []),
  );
  return status;
}
