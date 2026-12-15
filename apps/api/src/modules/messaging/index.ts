// Module: messaging. Notification center, category settings, push (later SMS, WhatsApp).
// This file is the only public door into the module. Other modules import from here only.
import { randomBytes } from "node:crypto";
import type { PushSender } from "../../integrations/push";
import type { Db } from "../../platform/db";
import type { EventBus } from "../../platform/events";
import type { Logger } from "../../platform/logger";
import type { ErrorReporter } from "../../platform/monitoring";
import type { OffersSent } from "../dispatch";
import { makeUnsubscribeToken, readUnsubscribeToken } from "./adapters/crypto/unsubscribe-token";
import { createEmailRepo } from "./adapters/db/email.repo";
import { createNotificationsRepo } from "./adapters/db/notifications.repo";
import { mountMessagingRoutes } from "./adapters/http/messaging.routes";
import { mountMessagingPages } from "./adapters/http/unsubscribe.page";
import {
  listNotifications,
  notificationSettings,
  quietHours,
  readNotification,
  setNotificationSetting,
  setQuietHours,
} from "./application/center";
import { prepareCustomerEmail } from "./application/customer-email";
import { notifyOffers, pushSaved } from "./application/send";
import { unsubscribe, unsubscribeTarget } from "./application/unsubscribe";

export type { CustomerEmail, PreparedEmail } from "./application/customer-email";
export { makeUnsubscribeToken, mountMessagingPages, mountMessagingRoutes, readUnsubscribeToken };

/** Key and public https base of the links in customer emails (platform/config emailLinks). */
export interface EmailLinks {
  secret: string;
  publicApiUrl: string;
}

export function createMessagingModule(deps: {
  db: Db;
  push: PushSender;
  logger: Logger;
  errorReporter: ErrorReporter;
  /** Not set (tests only): a random key, so no outside link reads. */
  emailLinks?: EmailLinks | undefined;
}) {
  const notifications = createNotificationsRepo(deps.db);
  const emails = createEmailRepo(deps.db);
  const { secret, publicApiUrl } = deps.emailLinks ?? {
    secret: randomBytes(32).toString("hex"),
    publicApiUrl: "https://api.jovi.invalid",
  };
  const readToken = (token: string) => readUnsubscribeToken(secret, token);
  return {
    listNotifications: listNotifications({ notifications }),
    readNotification: readNotification({ notifications }),
    notificationSettings: notificationSettings({ notifications }),
    setNotificationSetting: setNotificationSetting({ notifications }),
    quietHours: quietHours({ notifications }),
    setQuietHours: setQuietHours({ notifications }),
    notifyOffers: notifyOffers({ notifications, ...deps }),
    pushSaved: pushSaved(deps),
    prepareCustomerEmail: prepareCustomerEmail({
      emails,
      unsubscribeUrl: (businessId, email) =>
        `${publicApiUrl}/email/unsubscribe/${makeUnsubscribeToken(secret, businessId, email)}`,
    }),
    unsubscribeTarget: unsubscribeTarget({ emails, readToken }),
    unsubscribe: unsubscribe({ emails, readToken }),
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
