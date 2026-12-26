// Spec: agent-os/specs/2026-12-15-0450-event-outbox
import { readdirSync, readFileSync } from "node:fs";
import { join } from "node:path";
import { fileURLToPath } from "node:url";
import { afterEach, describe, expect, it, vi } from "vitest";
import { z } from "zod";
import { createFakeDb } from "./db";
import { createInMemoryEventBus, type DomainEvent } from "./events";
import { createLogger } from "./logger";
import { createFakeErrorReporter } from "./monitoring";
import { createOutboxDeliverer, REQUEST_DELIVER_MAX, writeEvent } from "./outbox";

const BUSINESS = "0193b6a0-7c00-7000-8000-00000000000a";
const OLIVE = "0193b6a0-7c00-7000-8000-0000000000a0";
const JOB = "0193b6a0-7c00-7000-8000-0000000000c1";
const AT = "2026-12-15T04:50:00.000Z";

/** A row as `platform.claim_events` answers it (attempts already counted for this try). */
const row = (n: number, attempts = 1) => ({
  id: `0193b6a0-7c00-7000-8000-0000000000d${n}`,
  business_id: BUSINESS,
  name: "OffersSent",
  payload: { jobId: JOB, sentBy: OLIVE },
  occurred_at: AT,
  attempts,
});

/**
 * A database that claims the given rows once and keeps what the deliverer marks. event_failed
 * answers 'failed' at 10 attempts, like the SQL.
 */
function setup(rows: ReturnType<typeof row>[], listener: (event: DomainEvent) => Promise<void>) {
  let claimed = false;
  const db = createFakeDb((text, params) => {
    if (text.includes("claim_events") && !claimed) {
      claimed = true;
      return rows;
    }
    if (text.includes("event_failed")) {
      const attempts = rows.find((r) => r.id === params[0])?.attempts ?? 0;
      return [{ state: attempts >= 10 ? "failed" : "waiting" }];
    }
    return [];
  });
  const bus = createInMemoryEventBus();
  bus.subscribe("OffersSent", listener);
  const reporter = createFakeErrorReporter();
  const deliverer = createOutboxDeliverer({
    db,
    bus,
    logger: createLogger("fatal"),
    errorReporter: reporter,
  });
  const marks = (word: string) => db.calls.filter((call) => call.text.includes(word));
  return { deliverer, db, reporter, marks };
}

describe("outbox deliverer", () => {
  it("given a due `OffersSent` row, when the deliverer runs, then the messaging listener gets the event and the row is marked delivered", async () => {
    const seen: DomainEvent[] = [];
    const { deliverer, marks } = setup([row(1)], async (event) => {
      seen.push(event);
    });

    await deliverer.deliverDue();

    expect(seen).toEqual([
      {
        name: "OffersSent",
        businessId: BUSINESS,
        occurredAt: AT,
        payload: { jobId: JOB, sentBy: OLIVE },
      },
    ]);
    expect(marks("event_delivered").map((call) => call.params[0])).toEqual([row(1).id]);
    expect(marks("event_failed")).toHaveLength(0);
  });

  it("given a listener that throws, when the deliverer runs, then the row is marked failed with the error and the next row is still delivered", async () => {
    let first = true;
    const { deliverer, marks } = setup([row(1), row(2)], async () => {
      if (first) {
        first = false;
        throw new Error("center down");
      }
    });

    await deliverer.deliverDue();

    const failed = marks("event_failed");
    expect(failed.map((call) => call.params[0])).toEqual([row(1).id]);
    expect(String(failed[0]?.params[1])).toContain("center down");
    expect(marks("event_delivered").map((call) => call.params[0])).toEqual([row(2).id]);
  });

  it("Given a listener that throws a `ZodError` with a name as a key, when the row is marked failed, then the saved error has only the safe text, and a phone number is scrubbed", async () => {
    const errors = [
      z.record(z.string(), z.number()).safeParse({ "Maria Lopez": "x" }).error,
      new Error("customer +1 (512) 555-8172 has no email"),
    ];
    const { deliverer, marks } = setup([row(1), row(2)], async () => {
      throw errors.shift();
    });

    await deliverer.deliverDue();

    expect(marks("event_failed").map((call) => call.params[1])).toEqual([
      "Error: unreadable data at * (invalid_type)",
      "Error: customer [phone] has no email",
    ]);
  });

  it("given a row that reached 10 attempts, when it fails again, then the error is reported once to the error reporter", async () => {
    const { deliverer, reporter } = setup([row(1, 10)], async () => {
      throw new Error("center down");
    });

    await deliverer.deliverDue();

    expect(reporter.captured).toHaveLength(1);
    expect(String(reporter.captured[0]?.error)).toContain("center down");
  });

  it("given a row that failed before its 10th attempt, when it fails again, then nothing is reported yet", async () => {
    const { deliverer, reporter } = setup([row(1, 3)], async () => {
      throw new Error("center down");
    });

    await deliverer.deliverDue();

    expect(reporter.captured).toHaveLength(0);
  });
});

describe("outbox deliverer failures and timer", () => {
  afterEach(() => {
    vi.useRealTimers();
  });

  it("given a late failure on a row another deliverer already delivered, when event_failed answers no state, then nothing is reported", async () => {
    const db = createFakeDb((text) => (text.includes("claim_events") ? [row(1, 10)] : []));
    const bus = createInMemoryEventBus();
    bus.subscribe("OffersSent", async () => {
      throw new Error("center down");
    });
    const reporter = createFakeErrorReporter();
    const deliverer = createOutboxDeliverer({
      db,
      bus,
      logger: createLogger("fatal"),
      errorReporter: reporter,
    });

    await deliverer.deliverDue();

    expect(reporter.captured).toHaveLength(0);
  });

  it("given the claim fails, when the deliverer runs, then it does not throw and the error is reported", async () => {
    const db = createFakeDb(() => {
      throw new Error("db down");
    });
    const reporter = createFakeErrorReporter();
    const deliverer = createOutboxDeliverer({
      db,
      bus: createInMemoryEventBus(),
      logger: createLogger("fatal"),
      errorReporter: reporter,
    });

    await expect(deliverer.deliverDue()).resolves.toBeUndefined();

    expect(reporter.captured).toHaveLength(1);
    expect(String(reporter.captured[0]?.error)).toContain("db down");
  });

  it("given a run is still going, when the timer ticks again, then no second run starts; after stop no run starts", async () => {
    vi.useFakeTimers();
    const db = createFakeDb(() => []);
    // Counts started runs and holds each claim open until `finish` runs.
    let started = 0;
    let finish: () => void = () => undefined;
    const slowDb = {
      ...db,
      asSystem: <T>(work: Parameters<typeof db.asSystem<T>>[0]) => {
        started++;
        return new Promise<T>((resolve, reject) => {
          finish = () => void db.asSystem(work).then(resolve, reject);
        });
      },
    };
    const deliverer = createOutboxDeliverer({
      db: slowDb,
      bus: createInMemoryEventBus(),
      logger: createLogger("fatal"),
      errorReporter: createFakeErrorReporter(),
    });
    const setIntervalSpy = vi.spyOn(globalThis, "setInterval");

    const stop = deliverer.start(1000);
    await vi.advanceTimersByTimeAsync(3000);
    expect(started).toBe(1);
    finish();
    await vi.advanceTimersByTimeAsync(0);

    stop();
    await vi.advanceTimersByTimeAsync(5000);
    expect(started).toBe(1);
    // unref: the timer alone does not keep the process alive.
    const timer = setIntervalSpy.mock.results[0]?.value as { hasRef?: () => boolean };
    expect(timer.hasRef?.()).toBe(false);
  });
});

describe("writeEvent", () => {
  it("given an event, when it is written inside a transaction, then it calls platform.add_event with the business, name, time and ids-only payload on the caller's query", async () => {
    const db = createFakeDb(() => [{ id: row(1).id }]);
    const event = {
      name: "OffersSent",
      businessId: BUSINESS,
      occurredAt: AT,
      payload: { jobId: JOB, sentBy: OLIVE },
    };

    await db.asCaller(OLIVE, (query) => writeEvent(query, event));

    const call = db.calls.find((c) => c.text.includes("platform.add_event"));
    expect(call?.userId).toBe(OLIVE);
    expect(call?.params.slice(0, 3)).toEqual([BUSINESS, "OffersSent", AT]);
    const payload = call?.params[3];
    expect(typeof payload === "string" ? JSON.parse(payload) : payload).toEqual(event.payload);
  });
});

// One number for every request handler (B249). Spec: agent-os/specs/2026-12-19-0140-deliver-max-constant
describe("REQUEST_DELIVER_MAX", () => {
  it("is exported once, as 5", () => {
    expect(REQUEST_DELIVER_MAX).toBe(5);
  });

  it("is defined in no other file of apps/api/src", () => {
    const src = fileURLToPath(new URL("..", import.meta.url));
    const owners = readdirSync(src, { recursive: true, encoding: "utf8" })
      .filter((file) => file.endsWith(".ts") && !file.endsWith(".test.ts"))
      .filter((file) => /const REQUEST_DELIVER_MAX\b/.test(readFileSync(join(src, file), "utf8")));
    expect(owners).toEqual(["platform/outbox.ts"]);
  });
});
