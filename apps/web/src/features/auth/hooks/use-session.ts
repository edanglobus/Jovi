import { useEffect, useSyncExternalStore } from "react";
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
