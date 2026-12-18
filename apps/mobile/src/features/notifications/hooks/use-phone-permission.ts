// The phone's notification permission, read again each time a screen shows (the person may
// change it in the phone's settings and come back).
import { useFocusEffect } from "expo-router";
import { useCallback, useState } from "react";
import { type PermissionStatus, unavailablePermission } from "../permission";

// B73 swaps in the expo-notifications adapter here.
export const phonePermission = unavailablePermission;

export function usePhonePermission(): PermissionStatus {
  const [status, setStatus] = useState<PermissionStatus>("unavailable");
  useFocusEffect(
    useCallback(() => {
      let live = true;
      void phonePermission.status().then((next) => {
        if (live) setStatus(next);
      });
      return () => {
        live = false;
      };
    }, []),
  );
  return status;
}
