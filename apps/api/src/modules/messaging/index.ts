// Module: messaging. Notification center, category settings, push (later SMS, WhatsApp).
// This file is the only public door into the module. Other modules import from here only.
import type { Hono } from "hono";
import type { PushSender } from "../../integrations/push";
import type { Db } from "../../platform/db";
import type { EventBus } from "../../platform/events";
import type { AppEnv } from "../../platform/http";
import type { Logger } from "../../platform/logger";
import type { OffersSent } from "../dispatch";
import { createNotificationsRepo } from "./adapters/db/notifications.repo";
import {
  type MessagingRouteDeps,
  mountMessagingRoutes as mount,
} from "./adapters/http/messaging.routes";
import { listNotifications } from "./application/center";
import { notifyOffers } from "./application/send";

export function createMessagingModule(deps: { db: Db; push: PushSender; logger: Logger }) {
  const notifications = createNotificationsRepo(deps.db);
  return {
    notifications,
    listNotifications: listNotifications({ notifications }),
    notifyOffers: notifyOffers({ notifications, push: deps.push, logger: deps.logger }),
  };
}

export function mountMessagingRoutes(app: Hono<AppEnv>, deps: MessagingRouteDeps) {
  mount(app, deps);
}

/** The events messaging listens to. */
export function subscribeMessaging(
  events: EventBus,
  messaging: ReturnType<typeof createMessagingModule>,
) {
  events.subscribe<OffersSent>("OffersSent", messaging.notifyOffers);
}
