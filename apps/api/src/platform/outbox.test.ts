// Spec: agent-os/specs/2026-12-15-0450-event-outbox
import { describe, expect, it } from "vitest";
import { createFakeDb } from "./db";
import { createInMemoryEventBus, type DomainEvent } from "./events";
import { createLogger } from "./logger";
import { createFakeErrorReporter } from "./monitoring";
import { createOutboxDeliverer, writeEvent } from "./outbox";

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

/** A database that claims the given rows once and keeps what the deliverer marks. */
function setup(rows: ReturnType<typeof row>[], listener: (event: DomainEvent) => Promise<void>) {
  let claimed = false;
  const db = createFakeDb((text) => {
    if (text.includes("claim_events") && !claimed) {
      claimed = true;
      return rows;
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
