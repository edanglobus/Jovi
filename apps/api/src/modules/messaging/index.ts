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
  readNotification,
  setNotificationSetting,
} from "./application/center";
import { notifyOffers } from "./application/send";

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
    notifyOffers: notifyOffers({ notifications, ...deps }),
  };
}

/** The events messaging listens to. */
export function subscribeMessaging(
  events: EventBus,
  messaging: ReturnType<typeof createMessagingModule>,
) {
  events.subscribe<OffersSent>("OffersSent", messaging.notifyOffers);
}
