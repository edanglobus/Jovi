import { createDeleteAccountSteps } from "@jovi/shared";
import { useEffect, useRef, useState } from "react";
import { getApi } from "../../../api";
import { logOut } from "../../auth";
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
  // Redrawn each second so the wait for a new code counts down.
  return { steps, state: useSteps(steps, 1000) };
}
