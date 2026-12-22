// Runs push sign-up while the tabs are open (mounted once, in the tabs layout, so only signed
// in): channels and a save at start and each time the app comes back to the front, and the
// token removed before sign out. Spec: agent-os/specs/2026-12-22-0900-phone-push-signup
import { registerPushToken, removePushToken, valueOrThrow } from "@jovi/shared";
import { useEffect } from "react";
import { AppState } from "react-native";
import { api, onBeforeSignOut } from "../../auth";
import { createPushSignUp } from "../push-sign-up";
import { pushDevice } from "./use-phone-permission";

/** Longest wait for the token remove at sign out. */
const REMOVE_TIMEOUT_MS = 3000;

/** One per app run: it remembers the saved token, so the same token is not sent twice. */
export const pushSignUp = createPushSignUp({
  device: pushDevice,
  register: async (token) => {
    valueOrThrow(await api.call(registerPushToken, { body: { token } }));
  },
  remove: async (token) => {
    valueOrThrow(await api.call(removePushToken, { body: { token } }));
  },
  timeoutMs: REMOVE_TIMEOUT_MS,
});

export function usePushSignUp() {
  useEffect(() => {
    const stopBefore = onBeforeSignOut(pushSignUp.beforeSignOut);
    void pushSignUp.channels().then(pushSignUp.signUp);
    const onState = AppState.addEventListener("change", (state) => {
      if (state === "active") void pushSignUp.signUp();
    });
    return () => {
      stopBefore();
      onState.remove();
    };
  }, []);
}
