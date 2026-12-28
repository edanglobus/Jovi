// Spec: agent-os/specs/2026-12-15-0450-event-outbox
import { PRODUCT_NAME } from "@jovi/shared";
import { describe, expect, it } from "vitest";
import { createFakeDb } from "../../../platform/db";
import { createInMemoryEventBus } from "../../../platform/events";
import { createLogger, type Logger } from "../../../platform/logger";
import { createFakeErrorReporter } from "../../../platform/monitoring";
import { createOutboxDeliverer } from "../../../platform/outbox";
import { createTestEmailCap, createTestUses } from "../../../platform/testing";
import { createMessagingModule, subscribeMessaging } from "../index";
import type { PushPort } from "./ports";

const BUSINESS = "0193b6a0-7c00-7000-8000-00000000000a";
const OLIVE = "0193b6a0-7c00-7000-8000-0000000000a0";
const ANN = "0193b6a0-7c00-7000-8000-0000000000a1";
const DAN = "0193b6a0-7c00-7000-8000-0000000000a3";
const JOB = "0193b6a0-7c00-7000-8000-0000000000c1";
const AT = "2026-12-15T04:50:00.000Z";

const note = (n: number, userId: string, push = true) => ({
  id: `0193b6a0-7c00-7000-8000-0000000000d${n}`,
  business_id: BUSINESS,
  user_id: userId,
  category: "job_offer",
  job_id: JOB,
  created_at: "2026-12-15T04:50:00.123456+00:00",
  read_at: null,
  push,
});

// The push words the database answers with the offers (B208).
const WORDS = { job_type: "Lockout", area: "Brooklyn", urgent: true };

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
function setup({ saveFails = false, pushFails = false, claims = 1, quiet = [] as string[] } = {}) {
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
          notifications: fresh.map((tech, n) => note(n + 1, tech, !quiet.includes(tech))),
          words: WORDS,
        },
      },
    ];
  });
  const pushed: Parameters<PushPort["send"]>[0][] = [];
  const errors: string[] = [];
  const logged: unknown[] = [];
  const silent = createLogger("fatal");
  const logger: Logger = {
    ...silent,
    error: (message, fields) => {
      errors.push(message);
      logged.push({ message, fields });
    },
    child: (fields) => {
      logged.push({ child: fields });
      return logger;
    },
  };
  const reporter = createFakeErrorReporter();
  const messaging = createMessagingModule({
    emailCap: createTestEmailCap(),
    uses: createTestUses(),
    db,
    pushReceipts: { read: async () => new Map() },
    email: { send: async () => ({}) },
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
  return { messaging, db, pushed, errors, logged, reporter, deliverer };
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

// Spec: agent-os/specs/2026-12-18-2232-offer-push-area (acceptance "Push text (API)"), B208.
describe("offer push text", () => {
  it("given offers sent to two techs, when messaging handles OffersSent, then each push carries the same title and body", async () => {
    const { messaging, pushed } = setup();

    await messaging.notifyOffers(event);

    expect(pushed.map((p) => p.userId)).toEqual([ANN, DAN]);
    expect(pushed.map((p) => p.text)).toEqual([
      { title: "New job offer", body: "Lockout · Brooklyn · Urgent" },
      { title: "New job offer", body: "Lockout · Brooklyn · Urgent" },
    ]);
  });

  it("given a tech inside quiet hours, when the offer is notified, then the center row is saved and no push goes out (as today)", async () => {
    const { messaging, pushed, db } = setup({ quiet: [DAN] });

    await messaging.notifyOffers(event);

    expect(db.calls.some((call) => call.text.includes("notify_offers"))).toBe(true);
    expect(pushed.map((p) => p.userId)).toEqual([ANN]);
    expect(pushed[0]?.text).toEqual({
      title: "New job offer",
      body: "Lockout · Brooklyn · Urgent",
    });
  });

  it("given a failed offer push, when it is logged and reported, then the log has no title or body", async () => {
    const { messaging, errors, logged, reporter } = setup({ pushFails: true });

    await messaging.notifyOffers(event);

    expect(errors).toContain("push failed");
    const written = JSON.stringify([logged, reporter.captured]);
    expect(written).not.toContain("New job offer");
    expect(written).not.toContain("Brooklyn");
    expect(written).not.toContain("Lockout");
  });
});

// Spec: agent-os/specs/2026-12-22-1130-offer-push-buttons (B361): the offer routes need both ids.
describe("offer push ids", () => {
  it("Given an offer sent to two techs, when the pushes go out, then each carries the job's business and its own tech's id", async () => {
    const { messaging, pushed } = setup();

    await messaging.notifyOffers(event);

    expect(pushed).toMatchObject([
      { userId: ANN, businessId: BUSINESS, jobId: JOB, category: "job_offer" },
      { userId: DAN, businessId: BUSINESS, jobId: JOB, category: "job_offer" },
    ]);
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

/** Messaging wired to a bus, with a push that can fail. `facts` answers what the notice says about its job. */
function savedSetup({ pushFails = false, facts = (): unknown => null } = {}) {
  const db = createFakeDb((text) => (text.includes("notice_facts") ? [{ answer: facts() }] : []));
  const pushed: Parameters<PushPort["send"]>[0][] = [];
  const errors: string[] = [];
  const warnings: unknown[] = [];
  const quiet = createLogger("fatal");
  const logger: Logger = {
    ...quiet,
    error: (message) => errors.push(message),
    warn: (message, fields) => warnings.push({ message, fields }),
    child: () => logger,
  };
  const reporter = createFakeErrorReporter();
  const messaging = createMessagingModule({
    emailCap: createTestEmailCap(),
    uses: createTestUses(),
    db,
    pushReceipts: { read: async () => new Map() },
    email: { send: async () => ({}) },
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
  return { messaging, bus, pushed, errors, warnings, reporter, db };
}

describe("NotificationSaved", () => {
  it("given a delivered `NotificationSaved` event, when messaging handles it, then the user gets one push with the notification id, category and job id", async () => {
    const { bus, pushed } = savedSetup();

    await bus.publish(saved(goodPayload));

    expect(pushed).toEqual([
      {
        userId: OLIVE,
        businessId: BUSINESS,
        notificationId: NOTE,
        category: "job_not_taken",
        jobId: JOB,
        text: null,
      },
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

// Spec: agent-os/specs/2026-12-23-1332-estimate-approve-page
describe("A kind this API does not know (B527)", () => {
  it("Given a `NotificationSaved` of such a kind, when it runs, then nothing is pushed, a log line names the kind, and it is not tried again", async () => {
    const { bus, pushed, warnings, reporter } = savedSetup();

    const run = bus.publish(saved({ ...goodPayload, category: "brand_new" }));

    await expect(run).resolves.toBeUndefined();
    expect(pushed).toEqual([]);
    expect(reporter.captured).toEqual([]);
    expect(warnings).toEqual([
      {
        message: "push of an unknown kind dropped",
        fields: { notificationId: NOTE, category: "brand_new" },
      },
    ]);
  });
});

// Spec: agent-os/specs/2026-12-27-2050-notice-facts, B886.
describe("NotificationSaved push text", () => {
  const facts = {
    job_type: "Rekey",
    area: "Austin",
    scheduled_at: null,
    urgent: false,
    tech_first_name: "Dana",
  };

  it("Given a notice about a job, when it is pushed, then its line says which job, read as the person it goes to", async () => {
    const { bus, pushed, db } = savedSetup({
      facts: () => ({ time_zone: "America/New_York", facts }),
    });

    await bus.publish(saved(goodPayload));

    expect(pushed[0]?.text).toEqual({ body: "Rekey · Austin · Dana" });
    const read = db.calls.find((call) => call.text.includes("notice_facts"));
    expect(read).toMatchObject({ params: [NOTE], userId: OLIVE });
  });

  it("Given a job the person may not see now, when the notice is pushed, then it has its title alone", async () => {
    const { bus, pushed } = savedSetup({
      facts: () => ({ time_zone: "America/New_York", facts: null }),
    });

    await bus.publish(saved(goodPayload));

    expect(pushed).toHaveLength(1);
    expect(pushed[0]).toHaveProperty("text", null);
  });

  it("Given a notice about no job, when it is pushed, then no facts are asked", async () => {
    const { bus, pushed, db } = savedSetup();

    await bus.publish(saved({ ...goodPayload, jobId: null, category: "evening_summary" }));

    expect(pushed[0]).toHaveProperty("text", null);
    expect(db.calls).toEqual([]);
  });

  it("Given facts that can't be read, when the notice is pushed, then it has its title alone and the failure is reported", async () => {
    const { bus, pushed, errors, reporter } = savedSetup({
      facts: () => {
        throw new Error("db down");
      },
    });

    await bus.publish(saved(goodPayload));

    expect(pushed[0]).toHaveProperty("text", null);
    expect(errors).toEqual(["job facts of a push not read"]);
    expect(reporter.captured).toHaveLength(1);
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

// B173 acceptance "Notify the requester": the export_ready push words.
// Spec: agent-os/specs/2026-12-20-1910-large-export-queue
describe("export_ready push text", () => {
  it('LE22. Given an `export_ready` push, when it is sent, then its words are the fixed "Your Excel file is ready" text and it carries no link, number or name', async () => {
    const { bus, pushed } = savedSetup();

    await bus.publish(
      saved({ notificationId: NOTE, userId: OLIVE, jobId: null, category: "export_ready" }),
    );

    expect(pushed).toEqual([
      {
        userId: OLIVE,
        businessId: BUSINESS,
        notificationId: NOTE,
        category: "export_ready",
        jobId: null,
        text: {
          title: "Your Excel file is ready",
          body: `Open ${PRODUCT_NAME} to download it. It is kept for 7 days.`,
        },
      },
    ]);
    const words = JSON.stringify(pushed[0]?.text);
    expect(words).not.toMatch(/https?:|\.xlsx|\d{2,}/);
  });
});
