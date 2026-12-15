// The notification center and category settings (F17).
// Spec: agent-os/specs/2026-12-14-0900-notifications
import {
  err,
  type ListedNotification,
  lockedNotificationCategories,
  type NotificationCategory,
  type NotificationSetting,
  notificationAudience,
  notificationCategories,
  ok,
  type QuietHours,
  type Result,
} from "@jovi/shared";
import { decodeCursor, pageOfRows } from "../../../platform/cursor";
import type { NotificationsRepo, SavedSetting } from "./ports";

export const listNotifications =
  ({ notifications }: { notifications: NotificationsRepo }) =>
  async (
    userId: string,
    input: { businessId?: string | undefined; limit: number; cursor?: string | undefined },
  ): Promise<
    Result<{ items: ListedNotification[]; nextCursor: string | null }, "bad_cursor" | "not_found">
  > => {
    const before = input.cursor === undefined ? null : decodeCursor(input.cursor);
    if (input.cursor !== undefined && before === null) return err("bad_cursor");
    // One row more than asked tells whether another page follows.
    const page = await notifications.page(userId, {
      businessId: input.businessId ?? null,
      before,
      rows: input.limit + 1,
    });
    if (page.outcome === "not_found") return err("not_found");
    return ok(
      pageOfRows(
        page.notifications.map((n) => ({ at: n.at, id: n.notification.id, value: n.notification })),
        input.limit,
      ),
    );
  };

/** One category's setting as the app shows it. No saved row = on; locked ones are always on. */
export function settingOf(category: NotificationCategory, enabled = true): NotificationSetting {
  const locked = lockedNotificationCategories.includes(category);
  return { category, audience: notificationAudience[category], enabled: locked || enabled, locked };
}

/** Every category, with the caller's saved choices on top of the defaults. */
export function allSettings(saved: SavedSetting[]): NotificationSetting[] {
  return notificationCategories.map((category) =>
    settingOf(category, saved.find((s) => s.category === category)?.enabled),
  );
}

export const readNotification =
  ({ notifications }: { notifications: NotificationsRepo }) =>
  (userId: string, notificationId: string) =>
    notifications.markRead(userId, notificationId);

/** Every category for the caller in one business; null when they are not in it. */
export const notificationSettings =
  ({ notifications }: { notifications: NotificationsRepo }) =>
  async (userId: string, businessId: string): Promise<NotificationSetting[] | null> => {
    const saved = await notifications.settings(userId, businessId);
    return saved && allSettings(saved);
  };

export const setNotificationSetting =
  ({ notifications }: { notifications: NotificationsRepo }) =>
  async (
    userId: string,
    input: { businessId: string; category: NotificationCategory; enabled: boolean },
  ): Promise<Result<NotificationSetting, "locked" | "not_found">> => {
    const saved = await notifications.setSetting(
      userId,
      input.businessId,
      input.category,
      input.enabled,
    );
    if (saved.outcome !== "ok") return err(saved.outcome);
    return ok(settingOf(input.category, saved.enabled));
  };

/** The caller's quiet hours in one business (B75), null = none; undefined when not in it. */
export const quietHours =
  ({ notifications }: { notifications: NotificationsRepo }) =>
  async (userId: string, businessId: string): Promise<QuietHours | null | undefined> => {
    const found = await notifications.quietHours(userId, businessId);
    return found.outcome === "ok" ? found.quietHours : undefined;
  };

/** Sets or clears (null) the caller's quiet hours; undefined when they are not in the business. */
export const setQuietHours =
  ({ notifications }: { notifications: NotificationsRepo }) =>
  async (
    userId: string,
    input: { businessId: string; quietHours: QuietHours | null },
  ): Promise<QuietHours | null | undefined> => {
    const saved = await notifications.setQuietHours(userId, input.businessId, input.quietHours);
    return saved.outcome === "ok" ? saved.quietHours : undefined;
  };
