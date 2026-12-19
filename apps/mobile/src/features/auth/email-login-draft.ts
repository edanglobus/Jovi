// The sign up or reset in progress between its two screens (B132). Memory only: the password
// never goes into route params, storage or logs, and is dropped once used or abandoned.
import type { SignUpDetails } from "@jovi/shared";

export type EmailLoginDraft =
  | { kind: "sign_up"; details: SignUpDetails; sentAt: Date }
  | { kind: "reset"; name: string; sentAt: Date };

export function createEmailLoginDraft() {
  let draft: EmailLoginDraft | null = null;
  return {
    set(next: EmailLoginDraft) {
      draft = next;
    },
    /** The draft of this kind, or null (a stale screen starts again). */
    read<K extends EmailLoginDraft["kind"]>(kind: K): Extract<EmailLoginDraft, { kind: K }> | null {
      return draft?.kind === kind ? (draft as Extract<EmailLoginDraft, { kind: K }>) : null;
    },
    /** A resend moves the timer. */
    resent(sentAt: Date) {
      if (draft) draft = { ...draft, sentAt };
    },
    clear() {
      draft = null;
    },
  };
}

/** The app's one draft. */
export const emailLoginDraft = createEmailLoginDraft();
