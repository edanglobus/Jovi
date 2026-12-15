// Spec: agent-os/specs/2026-12-14-1830-offer-alert
import { OFFER_ALERT_MINUTES } from "@jovi/shared";
import { afterEach, describe, expect, it, vi } from "vitest";
import { createFakeDb } from "../../../platform/db";
import { createLogger, type Logger } from "../../../platform/logger";
import { createFakeErrorReporter } from "../../../platform/monitoring";
import { createMessagingModule } from "../index";
import type { PushPort } from "./ports";

const BUSINESS = "0193b6a0-7c00-7000-8000-00000000000a";
const OLIVE = "0193b6a0-7c00-7000-8000-0000000000a0";
const HAL = "0193b6a0-7c00-7000-8000-0000000000a5";
const JOB = "0193b6a0-7c00-7000-8000-0000000000c1";

const row = (n: number, userId: string) => ({
  id: `0193b6a0-7c00-7000-8000-0000000000d${n}`,
  business_id: BUSINESS,
  user_id: userId,
  category: "job_not_taken",
  job_id: JOB,
  created_at: `2026-12-14T09:00:0${n}.123456+00:00`,
  read_at: null,
  // Outside quiet hours (B75).
  push: true,
});

function setup({ dbFails = false, pushFailsFor = "" } = {}) {
  const db = createFakeDb(() => {
    if (dbFails) throw new Error("db down");
    return [{ answer: { outcome: "ok", notifications: [row(1, OLIVE), row(2, HAL)] } }];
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

describe("alertUnansweredOffers", () => {
  it("given the sweep answers new alerts, when it runs, then each recipient gets one push with the job id", async () => {
    const { messaging, db, push } = setup();

    await messaging.alertUnansweredOffers();

    expect(push.sent).toEqual([
      { userId: OLIVE, notificationId: expect.any(String), category: "job_not_taken", jobId: JOB },
      { userId: HAL, notificationId: expect.any(String), category: "job_not_taken", jobId: JOB },
    ]);
    expect(db.calls).toHaveLength(1);
    expect(db.calls[0]?.text).toContain("messaging.alert_unanswered_offers");
    expect(db.calls[0]?.params[0]).toBe(OFFER_ALERT_MINUTES);
  });

  it("given the push adapter fails for one recipient, when the sweep runs, then the others are pushed and the failure is logged and reported", async () => {
    const { messaging, push, errors, reporter } = setup({ pushFailsFor: OLIVE });

    await messaging.alertUnansweredOffers();

    expect(push.sent.map((m) => m.userId)).toEqual([HAL]);
    expect(errors).toEqual(["push failed"]);
    expect(reporter.captured).toHaveLength(1);
  });

  it("given the database fails, when the sweep runs, then it logs and reports and does not throw", async () => {
    const { messaging, push, errors, reporter } = setup({ dbFails: true });

    await expect(messaging.alertUnansweredOffers()).resolves.toBeUndefined();

    expect(push.sent).toEqual([]);
    expect(errors).toEqual(["offer alert sweep failed"]);
    expect(reporter.captured).toHaveLength(1);
  });
});

describe("startTimers", () => {
  afterEach(() => vi.useRealTimers());

  it("given the timer is started, when time passes, then the sweep runs every interval, and after stop it does not run again", async () => {
    vi.useFakeTimers();
    const { messaging, db } = setup();

    // The same timer runs the job reminder sweep too (B23); count the offer alert sweeps only.
    const alertSweeps = () =>
      db.calls.filter((call) => call.text.includes("messaging.alert_unanswered_offers"));
    const stop = messaging.startTimers(1000);
    await vi.advanceTimersByTimeAsync(3000);
    expect(alertSweeps()).toHaveLength(3);

    stop();
    await vi.advanceTimersByTimeAsync(3000);
    expect(alertSweeps()).toHaveLength(3);
    expect(db.calls).toHaveLength(6);
  });
});
