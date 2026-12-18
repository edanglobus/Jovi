import { type BusinessActions, businessesFromToken } from "@jovi/shared";
import { useEffect, useMemo, useSyncExternalStore } from "react";
import { getWebAuth, pageFor, type WebPage } from "../web-auth";

let started = false;

/** Which page the session gets: loading, log in, owner pages or "use the phone app". */
export function useWebPage(): WebPage {
  const { sessionStore } = getWebAuth();
  useEffect(() => {
    // Reads the tab's saved session once, then follows sign-in, refresh and sign-out.
    if (started) return;
    started = true;
    void sessionStore.start();
  }, [sessionStore]);
  return pageFor(useSyncExternalStore(sessionStore.subscribe, sessionStore.state));
}

/** The person's businesses and actions from the token (display only; the API checks). */
export function useBusinesses(): BusinessActions {
  const { sessionStore } = getWebAuth();
  const state = useSyncExternalStore(sessionStore.subscribe, sessionStore.state);
  return useMemo(
    () => (state.status === "signed_in" ? businessesFromToken(state.session.accessToken) : {}),
    [state],
  );
}

/** The signed-in person's id (New job's I'll take it, B156); null when signed out. */
export function useUserId(): string | null {
  const { sessionStore } = getWebAuth();
  const state = useSyncExternalStore(sessionStore.subscribe, sessionStore.state);
  return state.status === "signed_in" ? state.session.userId : null;
}
