import { useSyncExternalStore } from "react";

/** Reports false on `offline` and true on `online`. Returns stop. */
export function listenOnline(target: EventTarget, report: (online: boolean) => void): () => void {
  const offline = () => report(false);
  const online = () => report(true);
  target.addEventListener("offline", offline);
  target.addEventListener("online", online);
  return () => {
    target.removeEventListener("offline", offline);
    target.removeEventListener("online", online);
  };
}

const subscribe = (onChange: () => void) => listenOnline(window, onChange);

/** Whether the browser has a connection now. */
export const useOnline = (): boolean =>
  useSyncExternalStore(
    subscribe,
    () => navigator.onLine,
    () => true,
  );
