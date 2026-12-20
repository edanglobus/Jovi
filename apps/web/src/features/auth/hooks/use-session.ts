import { type BusinessActions, businessesFromToken } from "@jovi/shared";
import { useEffect, useMemo, useSyncExternalStore } from "react";
import { heldPage, setUpHold } from "../setup-hold";
import { getWebAuth, pageFor, type WebPage } from "../web-auth";

let started = false;

/** Which page the session gets: loading, log in, setup, owner pages or "use the phone app". */
export function useWebPage(): WebPage {
  const { sessionStore } = getWebAuth();
  useEffect(() => {
    // Reads the tab's saved session once, then follows sign-in, refresh and sign-out.
    if (started) return;
    started = true;
    void sessionStore.start();
  }, [sessionStore]);
  const page = pageFor(useSyncExternalStore(sessionStore.subscribe, sessionStore.state));
  const held = useSyncExternalStore(setUpHold.subscribe, setUpHold.isHeld);
  // A setup in flight keeps its page even once the refreshed token holds the business (B275).
  return heldPage(page, held);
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

/** The signed-in person's id, or null (display only; the API knows who calls). */
export function useUserId(): string | null {
  const { sessionStore } = getWebAuth();
  const state = useSyncExternalStore(sessionStore.subscribe, sessionStore.state);
  return state.status === "signed_in" ? state.session.userId : null;
}
