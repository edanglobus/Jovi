// Runs push sign-up while the tabs are open (mounted once, in the tabs layout, so only signed
// in): channels and a save at start and each time the app comes back to the front. The token is
// removed before sign out; when the session ends it is forgotten and delivery stops,
// also when it was already gone at app open (B512).
// Spec: agent-os/specs/2026-12-22-0900-phone-push-signup, 2026-12-23-0036-push-stops-with-session,
// 2026-12-23-2110-push-stops-dead-session
import { registerPushToken, removePushToken, valueOrThrow } from "@jovi/shared";
import { useEffect } from "react";
import { AppState } from "react-native";
import {
  api,
  hasSavedSession,
  onBeforeSignOut,
  onSignOut,
  sessionStore,
  useSignedIn,
} from "../../auth";
import { createPushSignUp, followSignedInRun } from "../push-sign-up";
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
  isSignedIn: () => sessionStore.state().status === "signed_in",
  timeoutMs: REMOVE_TIMEOUT_MS,
});

// For the whole app run, not the tabs: they are already gone when the session has ended.
followSignedInRun(pushSignUp, {
  session: sessionStore,
  hasSavedSession,
  onBeforeSignOut,
  onSignOut,
});

export function usePushSignUp() {
  const userId = useSignedIn()?.userId;
  useEffect(() => {
    if (userId === undefined) return;
    void pushSignUp.start();
    const onState = AppState.addEventListener("change", (state) => {
      if (state === "active") void pushSignUp.signUp();
    });
    return () => onState.remove();
  }, [userId]);
}
