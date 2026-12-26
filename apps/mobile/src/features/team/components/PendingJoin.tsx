// After log in or create account from the Invitation screen, Today opens the Join sheet once
// for the kept token (B38). Nothing kept: nothing shows.
import { useState } from "react";
import { afterSignIn, inviteTokens } from "../join-invite";
import { JoinSheet } from "./JoinSheet";

/** `isOpen`: the person came from an invite, so Today offers nothing else yet (B473). */
export function usePendingJoin() {
  // Peek, not take: StrictMode runs this twice, and a take would leave the second run empty.
  // The token is taken when the sheet closes, so it shows once.
  const [token, setToken] = useState(() => inviteTokens.peek());
  const close = () => {
    afterSignIn(inviteTokens);
    setToken(null);
  };
  return { isOpen: token !== null, token, close };
}

export function PendingJoin({ token, close }: ReturnType<typeof usePendingJoin>) {
  return token ? <JoinSheet token={token} onClose={close} /> : null;
}
