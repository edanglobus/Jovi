// Reminder before a scheduled job (F11, F17, B23): a timer asks the database which taken jobs start soon.
// Spec: agent-os/specs/2026-12-14-2030-calendar
import { JOB_REMINDER_MINUTES } from "@jovi/shared";
import type { Logger } from "../../../platform/logger";
import type { ErrorReporter } from "../../../platform/monitoring";
import type { NotificationsRepo, PushPort } from "./ports";
import { pushAll } from "./send";

/** Most reminders one sweep writes; the next sweep takes the rest. */
const MAX_REMINDERS_PER_SWEEP = 200;

interface ReminderDeps {
  notifications: NotificationsRepo;
  push: PushPort;
  logger: Logger;
  errorReporter: ErrorReporter;
}

/**
 * One sweep: the database writes the reminders (once per job and tech), then each new row is
 * pushed. Never throws: the timer must live on.
 */
export const remindScheduledJobs =
  ({ notifications, push, logger, errorReporter }: ReminderDeps) =>
  async (): Promise<void> => {
    const fail = (message: string, error: unknown, fields = {}) => {
      logger.error(message, { error, ...fields });
      errorReporter.capture(error, { job: "job_reminder", ...fields });
    };
    let saved: Awaited<ReturnType<NotificationsRepo["remindScheduledJobs"]>>;
    try {
      saved = await notifications.remindScheduledJobs(
        JOB_REMINDER_MINUTES,
        MAX_REMINDERS_PER_SWEEP,
      );
    } catch (error) {
      fail("job reminder sweep failed", error);
      return;
    }
    await pushAll(push, saved, fail);
  };
