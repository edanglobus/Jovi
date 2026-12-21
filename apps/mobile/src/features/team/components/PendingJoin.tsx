// After log in or create account from the Invitation screen, Today opens the Join sheet once
// for the kept token (B38). Nothing kept: nothing shows.
import { useState } from "react";
import { afterSignIn, inviteTokens } from "../join-invite";
import { JoinSheet } from "./JoinSheet";

export function PendingJoin() {
  // Peek, not take: StrictMode runs this twice, and a take would leave the second run empty.
  // The token is taken when the sheet closes, so it shows once.
  const [token, setToken] = useState(() => inviteTokens.peek());
  if (!token) return null;
  const close = () => {
    afterSignIn(inviteTokens);
    setToken(null);
  };
  return <JoinSheet token={token} onClose={close} />;
}
