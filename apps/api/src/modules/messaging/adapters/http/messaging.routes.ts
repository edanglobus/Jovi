// HTTP side of the notification center and settings (spec 2026-12-14-0900-notifications).
import {
  listNotificationSettings,
  listNotifications as listRoute,
  readNotification,
  setNotificationSetting,
} from "@jovi/shared";
import type { Hono } from "hono";
import { conflict, notFound, validationFailed } from "../../../../platform/errors";
import { type AppEnv, assertMember, mountRoute } from "../../../../platform/http";
import { allSettings, type listNotifications, settingOf } from "../../application/center";
import type { NotificationsRepo } from "../../application/ports";

export interface MessagingRouteDeps {
  notifications: NotificationsRepo;
  listNotifications: ReturnType<typeof listNotifications>;
}

const notFoundError = () => notFound("not_found", "Not found");

export function mountMessagingRoutes(app: Hono<AppEnv>, deps: MessagingRouteDeps) {
  mountRoute(app, listRoute, async ({ caller, query }) => {
    if (query.businessId !== undefined) assertMember(caller, query.businessId);
    const result = await deps.listNotifications(caller.userId, query);
    if (result.ok) return result.value;
    switch (result.error) {
      case "bad_cursor":
        throw validationFailed([{ path: "cursor", message: "This cursor is not from this list" }]);
      case "not_found":
        throw notFoundError();
    }
  });

  mountRoute(app, readNotification, async ({ caller, params }) => {
    const notification = await deps.notifications.markRead(caller.userId, params.notificationId);
    if (!notification) throw notFoundError();
    return { notification };
  });

  mountRoute(app, listNotificationSettings, async ({ caller, query }) => {
    assertMember(caller, query.businessId);
    const saved = await deps.notifications.settings(caller.userId, query.businessId);
    if (!saved) throw notFoundError();
    return { settings: allSettings(saved) };
  });

  mountRoute(app, setNotificationSetting, async ({ caller, params, body }) => {
    assertMember(caller, body.businessId);
    const saved = await deps.notifications.setSetting(
      caller.userId,
      body.businessId,
      params.category,
      body.enabled,
    );
    switch (saved.outcome) {
      case "ok":
        return { setting: settingOf(params.category, saved.enabled) };
      case "locked":
        throw conflict("category_locked", "Job offers are always on");
      case "not_found":
        throw notFoundError();
    }
  });
}
