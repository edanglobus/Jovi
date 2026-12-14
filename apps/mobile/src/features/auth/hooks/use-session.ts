import type { BusinessActions } from "@jovi/shared";
import { useEffect, useMemo, useSyncExternalStore } from "react";
import { sessionStore } from "../app-auth";
import { businessesFromToken } from "../claims";
import { screenFor } from "../session";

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

export const signOut = () => sessionStore.signOut();

/** Who is signed in and their businesses (from the token, display only). Null when signed out. */
export function useSignedIn(): { userId: string; businesses: BusinessActions } | null {
  const state = useSyncExternalStore(sessionStore.subscribe, sessionStore.state);
  const session = state.status === "signed_in" ? state.session : null;
  return useMemo(
    () =>
      session
        ? { userId: session.userId, businesses: businessesFromToken(session.accessToken) }
        : null,
    [session],
  );
}
