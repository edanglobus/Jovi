// The email change in progress between Change email and its code step (B278). Memory only, like
// auth/email-login-draft.ts: the password rides along for "Send a new code" and never goes into
// route params, storage or logs. It goes when the code step closes, the whole draft when the
// code is confirmed, a new change starts, or the person signs out (the next person on the phone
// never sees it). The app's one draft: hooks/app-email-change-draft.ts.
import type { SessionState, SessionStore } from "@jovi/shared";

export interface EmailChangeDraft {
  email: string;
  /** Only while the code step is open: null once it closed. */
  password: string | null;
  sentAt: Date;
  /** From the 202: how long before a new code may be asked for. */
  resendAfterSeconds: number;
}

export function createEmailChangeDraft() {
  let draft: EmailChangeDraft | null = null;
  return {
    set(next: EmailChangeDraft) {
      draft = next;
    },
    read: (): EmailChangeDraft | null => draft,
    /** A new code was sent: the wait starts again. */
    resent(sentAt: Date, resendAfterSeconds: number) {
      if (draft) draft = { ...draft, sentAt, resendAfterSeconds };
    },
    /** The code step closed: the new email stays for Change email, the password goes. */
    forgetPassword() {
      if (draft) draft = { ...draft, password: null };
    },
    clear() {
      draft = null;
    },
  };
}

export type EmailChangeDraftStore = ReturnType<typeof createEmailChangeDraft>;

const whoIn = (state: SessionState) => (state.status === "signed_in" ? state.session.userId : null);

/** Drops the draft on every sign out, also one from a 401 that skips the sign out steps, and
 * when someone else signs in. */
export function clearDraftOnSignOut(
  draft: Pick<EmailChangeDraftStore, "clear">,
  deps: {
    onSignOut: (step: () => Promise<void>) => () => void;
    session: Pick<SessionStore, "state" | "subscribe">;
  },
): () => void {
  const stopSignOut = deps.onSignOut(async () => draft.clear());
  let who = whoIn(deps.session.state());
  const stopWatch = deps.session.subscribe(() => {
    const now = whoIn(deps.session.state());
    if (now === null || now !== who) draft.clear();
    who = now;
  });
  return () => {
    stopSignOut();
    stopWatch();
  };
}
