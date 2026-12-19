// Module: messaging. Notification center, category settings, push (later SMS, WhatsApp).
// This file is the only public door into the module. Other modules import from here only.
import type { PushSender } from "../../integrations/push";
import type { Db } from "../../platform/db";
import type { EventBus } from "../../platform/events";
import type { Logger } from "../../platform/logger";
import type { ErrorReporter } from "../../platform/monitoring";
import type { OffersSent } from "../dispatch";
import { makeReceiptToken, readReceiptToken } from "./adapters/crypto/receipt-token";
import {
  makeStableUnsubscribeToken,
  makeUnsubscribeToken,
  readUnsubscribeToken,
} from "./adapters/crypto/unsubscribe-token";
import { createEmailRepo } from "./adapters/db/email.repo";
import { createNotificationsRepo } from "./adapters/db/notifications.repo";
import { createReceiptRepo } from "./adapters/db/receipt.repo";
import { createReviewRequestRepo } from "./adapters/db/review-request.repo";
import { mountMessagingRoutes } from "./adapters/http/messaging.routes";
import { mountReceiptPage, type ReceiptPageDeps } from "./adapters/http/receipt.page";
import { mountUnsubscribePages, type UnsubscribePageDeps } from "./adapters/http/unsubscribe.page";
import {
  listNotifications,
  notificationSettings,
  quietHours,
  readNotification,
  setNotificationSetting,
  setQuietHours,
} from "./application/center";
import { prepareCustomerEmail } from "./application/customer-email";
import { type JobMovedOnTheWay, sendOnTheWay } from "./application/on-the-way";
import type { EmailPort } from "./application/ports";
import { type JobDone, receiptPage, sendReceipt } from "./application/receipt";
import { type ReviewRequestDue, sendReviewRequest } from "./application/review-request";
import { notifyOffers, pushSaved } from "./application/send";
import { unsubscribe, unsubscribeTarget } from "./application/unsubscribe";

export type { CustomerEmail, PreparedEmail } from "./application/customer-email";
export type { JobMovedOnTheWay } from "./application/on-the-way";
export type { JobDone } from "./application/receipt";
export type { ReviewRequestDue } from "./application/review-request";
export {
  makeReceiptToken,
  makeUnsubscribeToken,
  mountMessagingRoutes,
  readReceiptToken,
  readUnsubscribeToken,
};

/** The customer pages outside /v1: unsubscribe (B125) and receipt (B126). */
export function mountMessagingPages(
  app: Parameters<typeof mountUnsubscribePages>[0],
  deps: UnsubscribePageDeps & ReceiptPageDeps,
) {
  mountUnsubscribePages(app, deps);
  mountReceiptPage(app, deps);
}

/** Key and public https base of the links in customer emails (platform/config emailLinks). */
export interface EmailLinks {
  secret: string;
  publicApiUrl: string;
}

export function createMessagingModule(deps: {
  db: Db;
  push: PushSender;
  /** The email port (integrations/email EmailSender), wrapped by outsideTransaction. */
  email: EmailPort;
  logger: Logger;
  errorReporter: ErrorReporter;
  /** Built once at startup by platform/config emailLinks (its random-key fallback lives there). */
  emailLinks: EmailLinks;
}) {
  const notifications = createNotificationsRepo(deps.db);
  const emails = createEmailRepo(deps.db);
  const receipts = createReceiptRepo(deps.db);
  const reviewRequests = createReviewRequestRepo(deps.db);
  const { secret, publicApiUrl } = deps.emailLinks;
  const readToken = (token: string) => readUnsubscribeToken(secret, token);
  const unsubscribeUrl = (businessId: string, email: string) =>
    `${publicApiUrl}/email/unsubscribe/${makeUnsubscribeToken(secret, businessId, email)}`;
  // Stable: a retried send carries the same key, so it must carry the same body.
  const stableUnsubscribeUrl = (businessId: string, email: string) =>
    `${publicApiUrl}/email/unsubscribe/${makeStableUnsubscribeToken(secret, businessId, email)}`;
  return {
    listNotifications: listNotifications({ notifications }),
    readNotification: readNotification({ notifications }),
    notificationSettings: notificationSettings({ notifications }),
    setNotificationSetting: setNotificationSetting({ notifications }),
    quietHours: quietHours({ notifications }),
    setQuietHours: setQuietHours({ notifications }),
    notifyOffers: notifyOffers({ notifications, ...deps }),
    pushSaved: pushSaved(deps),
    prepareCustomerEmail: prepareCustomerEmail({ emails, unsubscribeUrl }),
    sendOnTheWay: sendOnTheWay({ emails, unsubscribeUrl: stableUnsubscribeUrl, ...deps }),
    sendReceipt: sendReceipt({
      receipts,
      unsubscribeUrl: stableUnsubscribeUrl,
      receiptUrl: (businessId, jobId) =>
        `${publicApiUrl}/r/${makeReceiptToken(secret, businessId, jobId)}`,
      ...deps,
    }),
    sendReviewRequest: sendReviewRequest({
      reviewRequests,
      unsubscribeUrl: stableUnsubscribeUrl,
      ...deps,
    }),
    receiptPage: receiptPage({
      receipts,
      readToken: (token) => readReceiptToken(secret, token),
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
  // Written by the jobs trigger queue_on_the_way (B128).
  events.subscribe<JobMovedOnTheWay>("JobMovedOnTheWay", messaging.sendOnTheWay);
  // Written by the jobs trigger queue_receipt (B126).
  events.subscribe<JobDone>("JobDone", messaging.sendReceipt);
  // Written by the pg_cron sweep queue-review-requests (B127).
  events.subscribe<ReviewRequestDue>("ReviewRequestDue", messaging.sendReviewRequest);
}
