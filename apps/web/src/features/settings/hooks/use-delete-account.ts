import { createDeleteAccountSteps } from "@jovi/shared";
import { useBlocker } from "@tanstack/react-router";
import { useCallback, useEffect, useRef, useState } from "react";
import { getApi } from "../../../api";
import { logOut } from "../../auth";
import { mustStayOpen } from "../account";
import { useSteps } from "./use-steps";

/** The delete dialog's steps (B324), read fresh each time it opens. Nothing typed is kept. */
export function useDeleteAccount(loginEmail: string) {
  const email = useRef(loginEmail);
  email.current = loginEmail;
  const [steps] = useState(() =>
    createDeleteAccountSteps({
      api: getApi(),
      email: () => email.current,
      now: () => new Date(),
      logOut,
    }),
  );
  useEffect(() => {
    void steps.open();
  }, [steps]);
  // Back and forward wait for the answer. Only those: the page's own way to log in, at the end of
  // the session, always goes through, and so does a reload.
  const shouldBlockFn = useCallback(
    ({ action }: { action: string }) =>
      action !== "PUSH" && action !== "REPLACE" && mustStayOpen(steps.state()),
    [steps],
  );
  useBlocker({ shouldBlockFn, enableBeforeUnload: false });
  // Redrawn each second so the wait for a new code counts down.
  return { steps, state: useSteps(steps, 1000) };
}
