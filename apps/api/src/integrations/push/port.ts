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
