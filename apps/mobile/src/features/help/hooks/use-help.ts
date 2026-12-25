import { randomUUID } from "expo-crypto";
import { useEffect, useReducer, useState } from "react";
import { Linking } from "react-native";
import { config } from "../../../config";
import { api, sessionStore, useSignedIn } from "../../auth";
import { appVersion, deviceName } from "../app-version";
import { createHelp } from "../help";

/** Help (B328) for whoever opened the screen. */
export function useHelp() {
  const signedIn = useSignedIn();
  const [help] = useState(() =>
    createHelp({
      api,
      userId: signedIn?.userId ?? "",
      session: sessionStore,
      businesses: signedIn?.businesses ?? {},
      supportEmail: config.EXPO_PUBLIC_SUPPORT_EMAIL,
      apiUrl: config.EXPO_PUBLIC_API_URL,
      app: appVersion(),
      device: deviceName(),
      newKey: randomUUID,
      openUrl: (url) => Linking.openURL(url),
    }),
  );
  const [, redraw] = useReducer((n: number) => n + 1, 0);
  useEffect(() => help.subscribe(redraw), [help]);
  const { setText, send, emailUs, openLegal } = help;
  return { view: help.view(), setText, send, emailUs, openLegal };
}
