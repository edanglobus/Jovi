// The email change in progress between Change email and its code step (B278). Memory only, like
// auth/email-login-draft.ts: the password rides along for "Send a new code" and never goes into
// route params, storage or logs. Dropped once the code is confirmed.
export interface EmailChangeDraft {
  email: string;
  password: string;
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
    clear() {
      draft = null;
    },
  };
}

export type EmailChangeDraftStore = ReturnType<typeof createEmailChangeDraft>;

/** The app's one draft. */
export const emailChangeDraft = createEmailChangeDraft();
