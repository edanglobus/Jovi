// Spec: agent-os/specs/2026-12-14-2030-calendar
// Which jobs get a reminder, once only, and the category switch live in
// messaging.remind_scheduled_jobs (supabase/tests/calendar.sql). These tests check the sweep and
// the timer around it.
import { JOB_REMINDER_MINUTES } from "@jovi/shared";
import { afterEach, describe, expect, it, vi } from "vitest";
import { createFakeDb } from "../../../platform/db";
import { createLogger, type Logger } from "../../../platform/logger";
import { createFakeErrorReporter } from "../../../platform/monitoring";
import { createMessagingModule } from "../index";
import type { PushPort } from "./ports";

const BUSINESS = "0193b6a0-7c00-7000-8000-00000000000a";
const MIKE = "0193b6a0-7c00-7000-8000-0000000000a1";
const ANN = "0193b6a0-7c00-7000-8000-0000000000a2";
const JOB = "0193b6a0-7c00-7000-8000-0000000000c1";
const OTHER_JOB = "0193b6a0-7c00-7000-8000-0000000000c2";

const reminder = (n: number, userId: string, jobId: string) => ({
  id: `0193b6a0-7c00-7000-8000-0000000000d${n}`,
  business_id: BUSINESS,
  user_id: userId,
  category: "job_reminder",
  job_id: jobId,
  created_at: `2026-12-14T09:00:0${n}.123456+00:00`,
  read_at: null,
  // Outside quiet hours (B75).
  push: true,
});

const isReminderSweep = (text: string) => text.includes("messaging.remind_scheduled_jobs");

function setup({
  reminders = [reminder(1, MIKE, JOB)],
  remindFails = false,
  pushFailsFor = "",
} = {}) {
  const db = createFakeDb((text) => {
    if (isReminderSweep(text) && remindFails) throw new Error("db down");
    if (isReminderSweep(text)) return [{ answer: { outcome: "ok", notifications: reminders } }];
    return [{ answer: { outcome: "ok", notifications: [] } }];
  });
  const push = { sent: [] as Parameters<PushPort["send"]>[0][] };
  const errors: string[] = [];
  const quiet = createLogger("fatal");
  const logger: Logger = {
    ...quiet,
    error: (message) => errors.push(message),
    child: () => logger,
  };
  const reporter = createFakeErrorReporter();
  const messaging = createMessagingModule({
    db,
    push: {
      send: async (message) => {
        if (message.userId === pushFailsFor) throw new Error("push down");
        push.sent.push(message);
      },
    },
    logger,
    errorReporter: reporter,
  });
  return { messaging, db, push, errors, reporter };
}

describe("remindScheduledJobs", () => {
  it("given an accepted job scheduled 30 minutes from now or less, when the sweep runs, then its tech gets one `job_reminder` notification and one push", async () => {
    const { messaging, db, push } = setup();

    await messaging.remindScheduledJobs();

    expect(push.sent).toEqual([
      { userId: MIKE, notificationId: expect.any(String), category: "job_reminder", jobId: JOB },
    ]);
    expect(db.calls).toHaveLength(1);
    expect(db.calls[0]?.text).toContain("messaging.remind_scheduled_jobs");
    expect(db.calls[0]?.params[0]).toBe(JOB_REMINDER_MINUTES);
    expect(JOB_REMINDER_MINUTES).toBe(30);
  });

  it("given the sweep runs again, when the reminder was already made (the database answers none), then no second push is sent", async () => {
    const { messaging, push } = setup({ reminders: [] });

    await messaging.remindScheduledJobs();

    expect(push.sent).toEqual([]);
  });

  it("given the push fails for one tech, when the sweep runs, then it logs and reports and the other tech is still pushed", async () => {
    const { messaging, push, errors, reporter } = setup({
      reminders: [reminder(1, MIKE, JOB), reminder(2, ANN, OTHER_JOB)],
      pushFailsFor: MIKE,
    });

    await messaging.remindScheduledJobs();

    expect(push.sent.map((m) => m.userId)).toEqual([ANN]);
    expect(errors).toEqual(["push failed"]);
    expect(reporter.captured).toHaveLength(1);
  });

  it("given the sweep throws, when it runs, then it logs and reports and does not throw", async () => {
    const { messaging, push, errors, reporter } = setup({ remindFails: true });

    await expect(messaging.remindScheduledJobs()).resolves.toBeUndefined();

    expect(push.sent).toEqual([]);
    expect(errors).toHaveLength(1);
    expect(reporter.captured).toHaveLength(1);
  });
});

describe("the messaging timer", () => {
  afterEach(() => vi.useRealTimers());

  it("given the timer is started, when time passes, then each tick runs the offer alert sweep and the reminder sweep", async () => {
    vi.useFakeTimers();
    const { messaging, db } = setup();

    const stop = messaging.startTimers(1000);
    await vi.advanceTimersByTimeAsync(1000);
    stop();

    const texts = db.calls.map((call) => call.text);
    expect(texts.some((text) => text.includes("messaging.alert_unanswered_offers"))).toBe(true);
    expect(texts.some(isReminderSweep)).toBe(true);
  });

  it("given the push fails or the sweep throws, when the timer runs, then it logs and reports, and the timer keeps going", async () => {
    vi.useFakeTimers();
    const { messaging, db, errors, reporter } = setup({ remindFails: true });

    const stop = messaging.startTimers(1000);
    await vi.advanceTimersByTimeAsync(3000);
    stop();

    expect(db.calls.filter((call) => isReminderSweep(call.text))).toHaveLength(3);
    expect(errors).toHaveLength(3);
    expect(reporter.captured).toHaveLength(3);
  });
});
