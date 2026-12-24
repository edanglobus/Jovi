// Unsaved text (B334, moved down from estimates in B562): a link or Back asks first, and so does closing or reloading the tab.
import { useBlocker } from "@tanstack/react-router";
import { useCallback, useEffect } from "react";

const askBrowser = (event: Event) => event.preventDefault();

export function useLeaveCheck(changed: boolean) {
  useEffect(() => {
    if (!changed) return;
    window.addEventListener("beforeunload", askBrowser);
    return () => window.removeEventListener("beforeunload", askBrowser);
  }, [changed]);
  // Only what a person does. The gate's own way to log in, at the end of a session, is a REPLACE
  // and always goes through.
  const shouldBlockFn = useCallback(
    ({ action }: { action: string }) => changed && action !== "REPLACE",
    [changed],
  );
  const blocker = useBlocker({ shouldBlockFn, enableBeforeUnload: false, withResolver: true });
  return blocker.status === "blocked" ? { onLeave: blocker.proceed, onStay: blocker.reset } : null;
}
