// What the messaging use cases need from the outside. Adapters implement these.
import type {
  ListedNotification,
  Notification,
  NotificationCategory,
  QuietHours,
} from "@jovi/shared";

/** A center row with its owner and the raw database time (for the cursor). */
export interface SavedNotification {
  userId: string;
  notification: Notification;
  at: string;
  /** false: inside the person's quiet hours and not urgent (B75). The row stays; no push. */
  push: boolean;
}

/** A center row as the list shows it: with its business name and job title (B141). */
export interface ListedRow {
  notification: ListedNotification;
  at: string;
}

export interface SavedSetting {
  category: NotificationCategory;
  enabled: boolean;
}

export type PageOutcome = { outcome: "ok"; notifications: ListedRow[] } | { outcome: "not_found" };

/** The caller's quiet hours (null = none); not_found when they are not in the business. */
export type QuietHoursOutcome =
  | { outcome: "ok"; quietHours: QuietHours | null }
  | { outcome: "not_found" };

export type SetOutcome = { outcome: "ok"; enabled: boolean } | { outcome: "locked" | "not_found" };

/** Every call runs as the caller; the database keeps each person to their own rows. */
export interface NotificationsRepo {
  /** New job_offer rows for the job's open offers; empty when all were notified already. */
  notifyOffers(userId: string, businessId: string, jobId: string): Promise<SavedNotification[]>;
  /** Timer, no caller: new job_not_taken rows for offered jobs waiting too long. */
  alertUnansweredOffers(waitedMinutes: number, maxRows: number): Promise<SavedNotification[]>;
  /** Timer, no caller: new job_reminder rows for taken jobs starting within leadMinutes. */
  remindScheduledJobs(leadMinutes: number, maxRows: number): Promise<SavedNotification[]>;
  page(
    userId: string,
    request: { businessId: string | null; before: { at: string; id: string } | null; rows: number },
  ): Promise<PageOutcome>;
  markRead(userId: string, notificationId: string): Promise<Notification | null>;
  /** Saved settings only (no row = on); null when the caller is not in the business. */
  settings(userId: string, businessId: string): Promise<SavedSetting[] | null>;
  setSetting(
    userId: string,
    businessId: string,
    category: NotificationCategory,
    enabled: boolean,
  ): Promise<SetOutcome>;
  quietHours(userId: string, businessId: string): Promise<QuietHoursOutcome>;
  /** null clears them. */
  setQuietHours(
    userId: string,
    businessId: string,
    quietHours: QuietHours | null,
  ): Promise<QuietHoursOutcome>;
}

/**
 * Sends one push to a person's phones. Same shape as the push integration's PushMessage, kept here
 * because the application layer may not import integrations (boundaries).
 */
export interface PushPort {
  send(message: {
    userId: string;
    notificationId: string;
    category: NotificationCategory;
    jobId: string | null;
  }): Promise<void>;
}
