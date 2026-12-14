// Push port. Business code depends on this interface, never on a vendor SDK.
import type { NotificationCategory } from "@jovi/shared";

/** The app picks the words from the category; tapping opens the job (F17). */
export interface PushMessage {
  userId: string;
  notificationId: string;
  category: NotificationCategory;
  jobId: string | null;
}

export interface PushSender {
  send(message: PushMessage): Promise<void>;
}
