// Spec: agent-os/specs/2026-12-15-0450-event-outbox
import { describe, expect, it } from "vitest";
import { createFakeDb } from "../../../platform/db";
import { createInMemoryEventBus } from "../../../platform/events";
import { createLogger, type Logger } from "../../../platform/logger";
import { createFakeErrorReporter } from "../../../platform/monitoring";
import { createOutboxDeliverer } from "../../../platform/outbox";
import { createMessagingModule, subscribeMessaging } from "../index";
import type { PushPort } from "./ports";

const BUSINESS = "0193b6a0-7c00-7000-8000-00000000000a";
const OLIVE = "0193b6a0-7c00-7000-8000-0000000000a0";
const ANN = "0193b6a0-7c00-7000-8000-0000000000a1";
const DAN = "0193b6a0-7c00-7000-8000-0000000000a3";
const JOB = "0193b6a0-7c00-7000-8000-0000000000c1";
const AT = "2026-12-15T04:50:00.000Z";

const note = (n: number, userId: string) => ({
  id: `0193b6a0-7c00-7000-8000-0000000000d${n}`,
  business_id: BUSINESS,
  user_id: userId,
  category: "job_offer",
  job_id: JOB,
  created_at: "2026-12-15T04:50:00.123456+00:00",
  read_at: null,
  push: true,
});

const event = {
  name: "OffersSent",
  businessId: BUSINESS,
  occurredAt: AT,
  payload: { jobId: JOB, sentBy: OLIVE },
};

const outboxRow = {
  id: "0193b6a0-7c00-7000-8000-0000000000e9",
  business_id: BUSINESS,
  name: "OffersSent",
  payload: event.payload,
  occurred_at: AT,
  attempts: 1,
};

/** Messaging over a database that answers like the real one: techs notified once per job. */
function setup({ saveFails = false, pushFails = false, claims = 1 } = {}) {
  const notified = new Set<string>();
  let claimsLeft = claims;
  const db = createFakeDb((text) => {
    if (text.includes("claim_events")) return claimsLeft-- > 0 ? [outboxRow] : [];
    if (text.includes("event_delivered") || text.includes("event_failed")) return [];
    if (saveFails) throw new Error("db down");
    const fresh = [ANN, DAN].filter((tech) => !notified.has(tech));
    for (const tech of fresh) notified.add(tech);
    return [
      {
        answer: {
          outcome: "ok",
          notifications: fresh.map((tech, n) => note(n + 1, tech)),
        },
      },
    ];
  });
  const pushed: Parameters<PushPort["send"]>[0][] = [];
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
    emailLinks: {
      secret: "test-email-link-secret-0123456789abcdef",
      publicApiUrl: "https://api.jovi.invalid",
    },
    push: {
      send: async (message) => {
        if (pushFails) throw new Error("push down");
        pushed.push(message);
      },
    },
    logger,
    errorReporter: reporter,
  });
  /** A new deliverer, as after an API restart. */
  const deliverer = () => {
    const bus = createInMemoryEventBus();
    subscribeMessaging(bus, messaging);
    return createOutboxDeliverer({ db, bus, logger, errorReporter: reporter });
  };
  return { messaging, db, pushed, errors, reporter, deliverer };
}

describe("notifyOffers", () => {
  it("given saving the center rows fails, when `notifyOffers` runs, then it throws so the outbox retries", async () => {
    const { messaging, pushed } = setup({ saveFails: true });

    const run = messaging.notifyOffers(event);

    await expect(run).rejects.toThrow("db down");
    expect(pushed).toHaveLength(0);
  });

  it("given a push fails, when `notifyOffers` runs, then it reports the error and does not throw", async () => {
    const { messaging, errors, reporter } = setup({ pushFails: true });

    const run = messaging.notifyOffers(event);

    await expect(run).resolves.toBeUndefined();
    expect(errors).toContain("push failed");
    expect(reporter.captured.length).toBeGreaterThan(0);
  });
});

describe("offers through the outbox", () => {
  it("given the API stopped after the offer send committed and before delivery, when the deliverer's next run comes, then the techs get their job offer row and push", async () => {
    // The row waits in the outbox; a new deliverer (new process) picks it up.
    const { deliverer, pushed, db } = setup();

    await deliverer().deliverDue();

    expect(pushed.map((p) => p.userId)).toEqual([ANN, DAN]);
    expect(db.calls.some((call) => call.text.includes("notify_offers"))).toBe(true);
    expect(db.calls.some((call) => call.text.includes("event_delivered"))).toBe(true);
  });

  it("given the same `OffersSent` delivered twice, when messaging handles it, then each tech gets one job offer row and one push", async () => {
    const { deliverer, pushed } = setup({ claims: 2 });
    const run = deliverer();

    await run.deliverDue();
    await run.deliverDue();

    expect(pushed.map((p) => p.userId)).toEqual([ANN, DAN]);
  });
});

// Spec: agent-os/specs/2026-12-15-0724-offer-alert-cron
const NOTE = "0193b6a0-7c00-7000-8000-0000000000f1";
const saved = (payload: Record<string, unknown>) => ({
  name: "NotificationSaved",
  businessId: BUSINESS,
  occurredAt: AT,
  payload,
});
const goodPayload = {
  notificationId: NOTE,
  userId: OLIVE,
  jobId: JOB,
  category: "job_not_taken",
};

/** Messaging wired to a bus, with a push that can fail. No database call is expected. */
function savedSetup({ pushFails = false } = {}) {
  const db = createFakeDb(() => []);
  const pushed: Parameters<PushPort["send"]>[0][] = [];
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
    emailLinks: {
      secret: "test-email-link-secret-0123456789abcdef",
      publicApiUrl: "https://api.jovi.invalid",
    },
    push: {
      send: async (message) => {
        if (pushFails) throw new Error("push down");
        pushed.push(message);
      },
    },
    logger,
    errorReporter: reporter,
  });
  const bus = createInMemoryEventBus();
  subscribeMessaging(bus, messaging);
  return { messaging, bus, pushed, errors, reporter, db };
}

describe("NotificationSaved", () => {
  it("given a delivered `NotificationSaved` event, when messaging handles it, then the user gets one push with the notification id, category and job id", async () => {
    const { bus, pushed } = savedSetup();

    await bus.publish(saved(goodPayload));

    expect(pushed).toEqual([
      { userId: OLIVE, notificationId: NOTE, category: "job_not_taken", jobId: JOB },
    ]);
  });

  it("given the push fails, when messaging handles the event, then it reports the error and does not throw", async () => {
    const { bus, errors, reporter } = savedSetup({ pushFails: true });

    const run = bus.publish(saved(goodPayload));

    await expect(run).resolves.toBeUndefined();
    expect(errors).toContain("push failed");
    expect(reporter.captured.length).toBeGreaterThan(0);
  });

  it("given a `NotificationSaved` payload without a notification id, when messaging handles it, then it throws so the outbox retries", async () => {
    const { bus, pushed } = savedSetup();
    const { notificationId: _left, ...payload } = goodPayload;

    const run = bus.publish(saved(payload));

    await expect(run).rejects.toThrow();
    expect(pushed).toHaveLength(0);
  });

  it("given a `NotificationSaved` outbox row, when the deliverer runs, then the messaging listener pushes and the row is marked delivered", async () => {
    const { messaging, pushed } = savedSetup();
    let claimed = false;
    const db = createFakeDb((text) => {
      if (text.includes("claim_events") && !claimed) {
        claimed = true;
        return [{ ...outboxRow, name: "NotificationSaved", payload: goodPayload }];
      }
      return [];
    });
    const bus = createInMemoryEventBus();
    subscribeMessaging(bus, messaging);
    const deliverer = createOutboxDeliverer({
      db,
      bus,
      logger: createLogger("fatal"),
      errorReporter: createFakeErrorReporter(),
    });

    await deliverer.deliverDue();

    expect(pushed.map((p) => p.notificationId)).toEqual([NOTE]);
    expect(db.calls.some((call) => call.text.includes("event_delivered"))).toBe(true);
  });
});

describe("messaging module without the API timer", () => {
  it("given the messaging module, when it is built, then it has no `startTimers`, `alertUnansweredOffers` or `remindScheduledJobs`", () => {
    const { messaging } = savedSetup();

    const names = Object.keys(messaging);

    expect(names).not.toContain("startTimers");
    expect(names).not.toContain("alertUnansweredOffers");
    expect(names).not.toContain("remindScheduledJobs");
  });
});
