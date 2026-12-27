// Module: messaging. Notification center, category settings, push (later SMS, WhatsApp).
// This file is the only public door into the module. Other modules import from here only.
import type { PushSender } from "../../integrations/push";
import { realAddress } from "../../platform/config";
import type { Db } from "../../platform/db";
import type { EmailCap } from "../../platform/email-cap";
import type { EventBus } from "../../platform/events";
import type { Logger } from "../../platform/logger";
import type { ErrorReporter } from "../../platform/monitoring";
import type { OutboxDeliverer } from "../../platform/outbox";
import { type QueueHandlerEntry, queueHandler } from "../../platform/queue";
import type { RateLimits } from "../../platform/rate-limit";
import type { OffersSent } from "../dispatch";
import { makeEstimateToken, readEstimateToken } from "./adapters/crypto/estimate-token";
import { makeReceiptToken, readReceiptToken } from "./adapters/crypto/receipt-token";
import {
  makeStableUnsubscribeToken,
  makeUnsubscribeToken,
  readUnsubscribeToken,
} from "./adapters/crypto/unsubscribe-token";
import { createEmailRepo } from "./adapters/db/email.repo";
import { createEstimateRepo } from "./adapters/db/estimate.repo";
import { createEveningSummaryRepo } from "./adapters/db/evening-summary.repo";
import { createJobAddedRepo } from "./adapters/db/job-added.repo";
import { createNotificationsRepo } from "./adapters/db/notifications.repo";
import { createPushTicketsRepo } from "./adapters/db/push-receipts.repo";
import { createPushDevices, createPushTokensRepo } from "./adapters/db/push-tokens.repo";
import { createReceiptRepo } from "./adapters/db/receipt.repo";
import { createReceiptAsksRepo } from "./adapters/db/receipt-asks.repo";
import { createReplyAddress } from "./adapters/db/reply-address";
import { createReviewRequestRepo } from "./adapters/db/review-request.repo";
import { createSettleUpReminderRepo } from "./adapters/db/settle-up-reminder.repo";
import { createStuckJobRepo } from "./adapters/db/stuck-job.repo";
import { type EstimatePageDeps, mountEstimatePage } from "./adapters/http/estimate.page";
import { mountMessagingRoutes as mountCenterRoutes } from "./adapters/http/messaging.routes";
import { mountPushTokenRoutes } from "./adapters/http/push-tokens.routes";
import { mountReceiptPage, type ReceiptPageDeps } from "./adapters/http/receipt.page";
import { mountSendReceiptRoute } from "./adapters/http/send-receipt.routes";
import { mountUnsubscribePages, type UnsubscribePageDeps } from "./adapters/http/unsubscribe.page";
import { askReceipt } from "./application/ask-receipt";
import {
  listNotifications,
  notificationSettings,
  quietHours,
  readNotification,
  setNotificationSetting,
  setQuietHours,
} from "./application/center";
import { createCountedEmail, type EmailUses } from "./application/counted-email";
import { type LogoUrl, prepareCustomerEmail } from "./application/customer-email";
import { type EstimateSent, sendEstimateEmail } from "./application/estimate-email";
import { answerEstimate, estimatePage } from "./application/estimate-page";
import { eveningSummary } from "./application/evening-summary";
import { sendInvoiceEmail } from "./application/invoice-email";
import { tellJobAdded } from "./application/job-added-notice";
import { type JobMovedOnTheWay, sendOnTheWay } from "./application/on-the-way";
import type { EmailPort, PushReceiptsPort } from "./application/ports";
import { readPushReceipts } from "./application/push-receipts";
import { registerPushToken, removePushToken } from "./application/push-tokens";
import {
  estimateEmailFailedKind,
  eveningSummaryKind,
  jobAddedKind,
  readPushReceiptsKind,
  reviewRequestKind,
  settleUpReminderKind,
  stuckJobAlertKind,
} from "./application/queue-kinds";
import { type JobDone, receiptPage, sendReceipt } from "./application/receipt";
import { sendReviewRequest } from "./application/review-request";
import { notifyOffers, pushSaved } from "./application/send";
import { settleFailedEstimateEmail } from "./application/settle-failed-estimate-email";
import { settleUpReminder } from "./application/settle-up-reminder";
import { alertStuckJob } from "./application/stuck-job-alert";
import { unsubscribe, unsubscribeTarget } from "./application/unsubscribe";

export type { CustomerEmail, PreparedEmail } from "./application/customer-email";
export type { EstimateSent } from "./application/estimate-email";
export type { InvoiceEmail } from "./application/invoice-email";
export type { JobMovedOnTheWay } from "./application/on-the-way";
export type { JobDone } from "./application/receipt";
export {
  createPushDevices,
  makeEstimateToken,
  makeReceiptToken,
  makeUnsubscribeToken,
  mountSendReceiptRoute,
  readEstimateToken,
  readReceiptToken,
  readUnsubscribeToken,
};

/** The /v1 routes: notification center and settings, and push tokens (B73). */
export function mountMessagingRoutes(
  app: Parameters<typeof mountCenterRoutes>[0],
  deps: Parameters<typeof mountCenterRoutes>[1] & Parameters<typeof mountPushTokenRoutes>[1],
) {
  mountCenterRoutes(app, deps);
  mountPushTokenRoutes(app, deps);
}

/** The customer pages outside /v1: unsubscribe (B125), receipt (B126) and estimate (B333). */
export function mountMessagingPages(
  app: Parameters<typeof mountUnsubscribePages>[0],
  deps: UnsubscribePageDeps & ReceiptPageDeps & EstimatePageDeps,
) {
  mountUnsubscribePages(app, deps);
  mountReceiptPage(app, deps);
  mountEstimatePage(app, deps);
}

/** The owner's side of a receipt (B717): the ask. The send itself is the module's JobDone listener. */
export const createReceiptAsks = (deps: {
  db: Db;
  rateLimits: RateLimits;
  outbox: Pick<OutboxDeliverer, "deliverDue">;
}) => ({
  askReceipt: askReceipt({
    receiptAsks: createReceiptAsksRepo(deps.db, deps.rateLimits),
    outbox: deps.outbox,
  }),
});

/** Key and public https base of the links in customer emails (platform/config emailLinks). */
export interface EmailLinks {
  secret: string;
  publicApiUrl: string;
}

export function createMessagingModule(deps: {
  db: Db;
  push: PushSender;
  /** B360: Expo receipts (integrations/push PushReceipts), wrapped by outsideTransaction. */
  pushReceipts: PushReceiptsPort;
  /** The email port (integrations/email EmailSender), wrapped by outsideTransaction. */
  email: EmailPort;
  /** Every customer email is counted by it before the send (B467). */
  emailCap: EmailCap;
  /** The billing module: every customer email is counted for its business (B684). */
  uses: EmailUses;
  logger: Logger;
  errorReporter: ErrorReporter;
  /** Built once at startup by platform/config emailLinks (its random-key fallback lives there). */
  emailLinks: EmailLinks;
  /** B148: the files module's logo link; not set, emails and the receipt page show no logo. */
  logoUrl?: LogoUrl;
  /** B148: where logo images load from, for the receipt page CSP; not set, none. */
  logoImageSources?: () => string[];
}) {
  const notifications = createNotificationsRepo(deps.db);
  const emails = createEmailRepo(deps.db);
  const receipts = createReceiptRepo(deps.db);
  const reviewRequests = createReviewRequestRepo(deps.db);
  const stuckJobs = createStuckJobRepo(deps.db);
  const summaries = createEveningSummaryRepo(deps.db);
  const pushTokens = createPushTokensRepo(deps.db);
  const pushTickets = createPushTicketsRepo(deps.db);
  const { secret, publicApiUrl } = deps.emailLinks;
  const estimates = {
    estimates: createEstimateRepo(deps.db),
    readToken: (token: string) => readEstimateToken(secret, token),
    logoUrl: deps.logoUrl,
  };
  const webAddress = realAddress(deps.emailLinks);
  /** What every customer email needs. */
  const customerEmails = {
    ...deps,
    email: createCountedEmail(deps),
    replyAddress: createReplyAddress(deps.db, deps.logger),
    webAddress,
  };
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
    registerPushToken: registerPushToken({ pushTokens }),
    removePushToken: removePushToken({ pushTokens }),
    notifyOffers: notifyOffers({ notifications, ...deps }),
    pushSaved: pushSaved(deps),
    prepareCustomerEmail: prepareCustomerEmail({
      emails,
      unsubscribeUrl,
      webAddress,
      logoUrl: deps.logoUrl,
      replyAddress: customerEmails.replyAddress,
    }),
    sendOnTheWay: sendOnTheWay({
      emails,
      unsubscribeUrl: stableUnsubscribeUrl,
      ...customerEmails,
    }),
    sendReceipt: sendReceipt({
      receipts,
      unsubscribeUrl: stableUnsubscribeUrl,
      receiptUrl: (businessId, jobId, inbox) =>
        `${publicApiUrl}/r/${makeReceiptToken(secret, businessId, jobId, inbox)}`,
      ...customerEmails,
    }),
    sendEstimateEmail: sendEstimateEmail({
      ...estimates,
      unsubscribeUrl: stableUnsubscribeUrl,
      estimateUrl: (businessId, estimateId, inbox) =>
        `${publicApiUrl}/e/${makeEstimateToken(secret, businessId, estimateId, inbox)}`,
      ...customerEmails,
    }),
    settleFailedEstimateEmail: settleFailedEstimateEmail({ ...estimates, logger: deps.logger }),
    estimatePage: estimatePage(estimates),
    answerEstimate: answerEstimate(estimates),
    /** For the documents queue handler: the frozen invoice with its PDF (B410). */
    sendInvoiceEmail: sendInvoiceEmail({
      unsubscribeUrl: stableUnsubscribeUrl,
      ...customerEmails,
    }),
    sendReviewRequest: sendReviewRequest({
      reviewRequests,
      unsubscribeUrl: stableUnsubscribeUrl,
      ...customerEmails,
    }),
    alertStuckJob: alertStuckJob({ stuckJobs, logger: deps.logger }),
    tellJobAdded: tellJobAdded({ jobsAdded: createJobAddedRepo(deps.db), logger: deps.logger }),
    eveningSummary: eveningSummary({ summaries, ...deps }),
    settleUpReminder: settleUpReminder({
      reminders: createSettleUpReminderRepo(deps.db),
      ...deps,
    }),
    readPushReceipts: readPushReceipts({ pushTickets, ...deps }),
    receiptPage: receiptPage({
      receipts,
      readToken: (token) => readReceiptToken(secret, token),
      logoUrl: deps.logoUrl,
    }),
    logoImageSources: deps.logoImageSources ?? (() => []),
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
  // Written by messaging.ask_receipt (B717).
  events.subscribe<JobDone>("JobDone", messaging.sendReceipt);
  // Written by jobs.send_estimate (B333) and jobs.resend_estimate (B532).
  events.subscribe<EstimateSent>("EstimateSent", messaging.sendEstimateEmail);
}

/** The queue items messaging runs (B201), planned by the SQL; app.ts passes them to the worker. */
export function messagingQueueHandlers(
  messaging: ReturnType<typeof createMessagingModule>,
): QueueHandlerEntry[] {
  return [
    // Planned by the close (messaging.plan_review_request), 2 hours after it.
    queueHandler(reviewRequestKind, messaging.sendReviewRequest),
    // Planned by the move on the way (messaging.plan_stuck_alert), 60 minutes after it.
    queueHandler(stuckJobAlertKind, messaging.alertStuckJob),
    // Planned by a tech's add (messaging.plan_job_added, B435), when its undo ends.
    queueHandler(jobAddedKind, messaging.tellJobAdded),
    // Planned when the outbox gives up on EstimateSent (messaging.plan_estimate_email_failed, B532).
    queueHandler(estimateEmailFailedKind, messaging.settleFailedEstimateEmail),
    // Planned hourly by pg_cron (messaging.plan_evening_summaries) for 19:00 business time.
    queueHandler(eveningSummaryKind, messaging.eveningSummary),
    // Planned hourly by pg_cron (messaging.plan_settle_up_reminders) for 17:00 on the settle-up day.
    queueHandler(settleUpReminderKind, messaging.settleUpReminder),
    // Planned every 15 minutes by pg_cron (messaging.plan_push_receipt_reads, B360).
    queueHandler(readPushReceiptsKind, messaging.readPushReceipts),
  ];
}
