// After log in or create account from the Invitation screen, Today opens the Join sheet once
// for the kept token (B38). Nothing kept: nothing shows.
import { useState } from "react";
import { afterSignIn, inviteTokens } from "../join-invite";
import { JoinSheet } from "./JoinSheet";

export function PendingJoin() {
  const [pending, setPending] = useState(() => afterSignIn(inviteTokens));
  if (!pending) return null;
  return <JoinSheet token={pending.token} onClose={() => setPending(null)} />;
}
