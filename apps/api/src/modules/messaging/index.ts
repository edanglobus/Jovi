// Module: messaging. Notification center, category settings, push (later SMS, WhatsApp).
// This file is the only public door into the module. Other modules import from here only.
import type { PushSender } from "../../integrations/push";
import type { Db } from "../../platform/db";
import type { EventBus } from "../../platform/events";
import type { Logger } from "../../platform/logger";
import type { ErrorReporter } from "../../platform/monitoring";
import type { OffersSent } from "../dispatch";
import { createNotificationsRepo } from "./adapters/db/notifications.repo";
import { mountMessagingRoutes } from "./adapters/http/messaging.routes";
import {
  listNotifications,
  notificationSettings,
  quietHours,
  readNotification,
  setNotificationSetting,
  setQuietHours,
} from "./application/center";
import { notifyOffers, pushSaved } from "./application/send";

export { mountMessagingRoutes };

export function createMessagingModule(deps: {
  db: Db;
  push: PushSender;
  logger: Logger;
  errorReporter: ErrorReporter;
}) {
  const notifications = createNotificationsRepo(deps.db);
  return {
    listNotifications: listNotifications({ notifications }),
    readNotification: readNotification({ notifications }),
    notificationSettings: notificationSettings({ notifications }),
    setNotificationSetting: setNotificationSetting({ notifications }),
    quietHours: quietHours({ notifications }),
    setQuietHours: setQuietHours({ notifications }),
    notifyOffers: notifyOffers({ notifications, ...deps }),
    pushSaved: pushSaved(deps),
  };
}

/** The events messaging listens to. */
export function subscribeMessaging(
  events: EventBus,
  messaging: ReturnType<typeof createMessagingModule>,
) {
  events.subscribe<OffersSent>("OffersSent", messaging.notifyOffers);
  // Written by the pg_cron sweeps (offer alerts, job reminders; B93).
  events.subscribe("NotificationSaved", messaging.pushSaved);
}
