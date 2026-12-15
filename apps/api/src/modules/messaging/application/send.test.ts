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
