// Unanswered offer alert (F2, B22): a timer asks the database which offered jobs waited too long.
// Spec: agent-os/specs/2026-12-14-1830-offer-alert
import { OFFER_ALERT_MINUTES } from "@jovi/shared";
import type { Logger } from "../../../platform/logger";
import type { ErrorReporter } from "../../../platform/monitoring";
import type { NotificationsRepo, PushPort } from "./ports";
import { pushAll } from "./send";

/** How often the timer sweeps. A late alert is at most this much later than the set time. */
export const OFFER_ALERT_SWEEP_MS = 60_000;

/** Most alerts one sweep writes; the next sweep takes the rest. */
const MAX_ALERTS_PER_SWEEP = 200;

interface AlertDeps {
  notifications: NotificationsRepo;
  push: PushPort;
  logger: Logger;
  errorReporter: ErrorReporter;
}

/**
 * One sweep: the database writes the alerts (once per job and owner, so a second sweep or a second
 * API instance adds none), then each new row is pushed. Never throws: the timer must live on.
 */
export const alertUnansweredOffers =
  ({ notifications, push, logger, errorReporter }: AlertDeps) =>
  async (): Promise<void> => {
    const fail = (message: string, error: unknown, fields = {}) => {
      logger.error(message, { error, ...fields });
      errorReporter.capture(error, { job: "offer_alert", ...fields });
    };
    let saved: Awaited<ReturnType<NotificationsRepo["alertUnansweredOffers"]>>;
    try {
      saved = await notifications.alertUnansweredOffers(OFFER_ALERT_MINUTES, MAX_ALERTS_PER_SWEEP);
    } catch (error) {
      fail("offer alert sweep failed", error);
      return;
    }
    await pushAll(push, saved, fail);
  };

/** Runs `sweep` every `intervalMs`, never two at once. Answers the function that stops it. */
export function startOfferAlerts(sweep: () => Promise<void>, intervalMs: number): () => void {
  let running = false;
  const timer = setInterval(() => {
    if (running) return;
    running = true;
    void sweep().finally(() => {
      running = false;
    });
  }, intervalMs);
  // Do not keep the process alive for a timer alone.
  timer.unref();
  return () => clearInterval(timer);
}
