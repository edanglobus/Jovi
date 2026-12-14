import { useEffect, useSyncExternalStore } from "react";
import { sessionStore } from "../app-auth";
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
