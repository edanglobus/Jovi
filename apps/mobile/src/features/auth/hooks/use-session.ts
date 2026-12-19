import {
  type BusinessActions,
  businessesFromToken,
  businessesTruncatedFromToken,
} from "@jovi/shared";
import { useEffect, useMemo, useSyncExternalStore } from "react";
import { offlineSignal, sessionStore, signOutSteps } from "../app-auth";
import { screenFor } from "../shell-screen";

let started = false;

/** Which shell to show: loading, welcome or tabs. Reads the saved session once. */
export function useShellScreen() {
  useEffect(() => {
    if (started) return;
    started = true;
    void sessionStore.start();
  }, []);
  const state = useSyncExternalStore(sessionStore.subscribe, sessionStore.state);
  return screenFor(state);
}

/** Signs out and waits for every feature's wipe of its saved data. */
export const signOut = () => signOutSteps.signOut();

/**
 * Who is signed in, their businesses and whether the token left some out (from the token,
 * display only). Null when signed out.
 */
export function useSignedIn(): {
  userId: string;
  businesses: BusinessActions;
  businessesTruncated: boolean;
} | null {
  const state = useSyncExternalStore(sessionStore.subscribe, sessionStore.state);
  const session = state.status === "signed_in" ? state.session : null;
  return useMemo(
    () =>
      session
        ? {
            userId: session.userId,
            businesses: businessesFromToken(session.accessToken),
            businessesTruncated: businessesTruncatedFromToken(session.accessToken),
          }
        : null,
    [session],
  );
}

/** True while the last API call found no network (F15). */
export const useOffline = (): boolean =>
  useSyncExternalStore(offlineSignal.subscribe, offlineSignal.offline);
