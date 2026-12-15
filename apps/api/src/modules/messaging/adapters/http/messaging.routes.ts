// HTTP side of the notification center and settings (spec 2026-12-14-0900-notifications).
import {
  getQuietHours,
  listNotificationSettings,
  listNotifications as listRoute,
  readNotification,
  setNotificationSetting,
  setQuietHours,
} from "@jovi/shared";
import type { Hono } from "hono";
import { conflict, notFound, validationFailed } from "../../../../platform/errors";
import { type AppEnv, assertMember, mountRoute } from "../../../../platform/http";
import type {
  listNotifications,
  notificationSettings,
  quietHours,
  readNotification as readUseCase,
  setQuietHours as setQuietHoursUseCase,
  setNotificationSetting as setUseCase,
} from "../../application/center";

export interface MessagingRouteDeps {
  listNotifications: ReturnType<typeof listNotifications>;
  readNotification: ReturnType<typeof readUseCase>;
  notificationSettings: ReturnType<typeof notificationSettings>;
  setNotificationSetting: ReturnType<typeof setUseCase>;
  quietHours: ReturnType<typeof quietHours>;
  setQuietHours: ReturnType<typeof setQuietHoursUseCase>;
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
    const notification = await deps.readNotification(caller.userId, params.notificationId);
    if (!notification) throw notFoundError();
    return { notification };
  });

  mountRoute(app, listNotificationSettings, async ({ caller, query }) => {
    assertMember(caller, query.businessId);
    const settings = await deps.notificationSettings(caller.userId, query.businessId);
    if (!settings) throw notFoundError();
    return { settings };
  });

  mountRoute(app, setNotificationSetting, async ({ caller, params, body }) => {
    assertMember(caller, body.businessId);
    const saved = await deps.setNotificationSetting(caller.userId, {
      ...body,
      category: params.category,
    });
    if (saved.ok) return { setting: saved.value };
    switch (saved.error) {
      case "locked":
        throw conflict("category_locked", "Job offers are always on");
      case "not_found":
        throw notFoundError();
    }
  });

  // Quiet hours (B75): the caller's own record, any member.
  mountRoute(app, getQuietHours, async ({ caller, query }) => {
    assertMember(caller, query.businessId);
    const found = await deps.quietHours(caller.userId, query.businessId);
    if (found === undefined) throw notFoundError();
    return { quietHours: found };
  });

  mountRoute(app, setQuietHours, async ({ caller, body }) => {
    assertMember(caller, body.businessId);
    const saved = await deps.setQuietHours(caller.userId, body);
    if (saved === undefined) throw notFoundError();
    return { quietHours: saved };
  });
}
