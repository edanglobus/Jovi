// Opens what a tapped push is about and says which pushes show in front (B389). Mounted once, in
// the root layout: a tap can arrive signed out. Rules live in ../push-tap.ts.
import { readNotification } from "@jovi/shared";
import { router, useGlobalSearchParams, usePathname } from "expo-router";
import { useEffect } from "react";
import { api, sessionStore, valueOrThrow } from "../../auth";
import { createPushTaps, openPushTarget } from "../push-tap";
import { appFront } from "./app-front";
import { pushDevice } from "./use-phone-permission";

/** One per app run, so a tap opens once also when the layout mounts again. */
const taps = createPushTaps({
  device: pushDevice,
  session: sessionStore,
  front: appFront,
  open: (target, shown) => openPushTarget(target, shown, router),
  // The API keeps the first read time, so a repeat does no harm.
  markRead: async (notificationId) => {
    valueOrThrow(await api.call(readNotification, { params: { notificationId } }));
  },
});

/** `signedIn`: the signed-in routes exist now. */
export function usePushTaps(signedIn: boolean) {
  const pathname = usePathname();
  const { businessId } = useGlobalSearchParams();
  // On "/" `index` still has to send the person to Today: that would replace the target.
  const ready = signedIn && pathname !== "/";
  useEffect(
    () => taps.shows(ready ? { pathname, businessId } : null),
    [ready, pathname, businessId],
  );
  useEffect(() => taps.start(), []);
}
