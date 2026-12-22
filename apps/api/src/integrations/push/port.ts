// Push port. Business code depends on this interface, never on a vendor SDK.
import type { NotificationCategory } from "@jovi/shared";

/** Tapping opens the job (F17). text null: the app picks the words from the category. */
export interface PushMessage {
  userId: string;
  notificationId: string;
  category: NotificationCategory;
  jobId: string | null;
  /** Shown on a locked phone, where no app code runs (B208). Never logged. */
  text: { title: string; body: string } | null;
}

export interface PushSender {
  send(message: PushMessage): Promise<void>;
}

/** The phones of a person (messaging keeps them). The integration imports no module. */
export interface PushDevices {
  /** The person's push tokens; none for a deleted account. Never logged. */
  tokensOf(userId: string): Promise<string[]>;
  /** Expo said these phones are gone (DeviceNotRegistered). */
  forget(tokens: string[]): Promise<void>;
}

export type PushFailReason = "rejected" | "not_allowed" | "unavailable";

/** A failed push. Holds no token, title or body: callers report it. */
export class PushSendFailed extends Error {
  readonly reason: PushFailReason;
  readonly status: number | undefined;

  constructor(reason: PushFailReason, status?: number) {
    super(status === undefined ? "Push provider call failed" : `Push provider answered ${status}`);
    this.name = "PushSendFailed";
    this.reason = reason;
    this.status = status;
  }
}
