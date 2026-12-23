// A listener or queue handler that throws `TryLater` waits, it did not fail (B467). The SQL side
// (the try is given back, 25 hours at most) is in supabase/tests/try_later.sql.
// Spec: agent-os/specs/2026-12-23-1045-daily-email-cap
import { describe, expect, it } from "vitest";
import { z } from "zod";
import { createFakeDb } from "./db";
import { createInMemoryEventBus } from "./events";
import { createLogger } from "./logger";
import { createFakeErrorReporter } from "./monitoring";
import { createOutboxDeliverer } from "./outbox";
import { createQueueWorker, defineQueueKind, queueHandler } from "./queue";
import { TryLater } from "./try-later";

const BUSINESS = "0193b6a0-7c00-7000-8000-00000000000a";
const ROW = "0193b6a0-7c00-7000-8000-0000000000d1";
const LATER = new Date("2026-12-24T00:01:00.000Z");

const laterKind = defineQueueKind("test.try_later", { schema: z.object({}) });

/** Hands out one claimed row and keeps what the worker marks and logs. */
function setup(row: Record<string, unknown>) {
  const due = [{ id: ROW, business_id: BUSINESS, payload: {}, ...row }];
  const db = createFakeDb((text) => (text.includes("claim_") ? due.splice(0) : []));
  const lines: { severity: string }[] = [];
  const logger = createLogger("debug", {}, (line) => lines.push(JSON.parse(line)));
  const errorReporter = createFakeErrorReporter();
  const marks = () =>
    db.calls
      .filter((call) => !call.text.includes("claim_"))
      .map((call) => ({
        name: call.text.match(/platform\.(\w+)/)?.[1],
        id: call.params[0],
        at: new Date(String(call.params[1])).toISOString(),
      }));
  const problems = () => lines.filter((line) => !["DEBUG", "INFO"].includes(line.severity));
  return { deps: { db, logger, errorReporter }, marks, problems, errorReporter };
}

describe("TryLater", () => {
  it("Given a listener that throws `TryLater`, when the outbox runs it, then the row waits and no error is logged as a failure or reported", async () => {
    const { deps, marks, problems, errorReporter } = setup({
      name: "JobDone",
      occurred_at: "2026-12-23T12:00:00.000Z",
      attempts: 10,
    });
    const bus = createInMemoryEventBus();
    bus.subscribe("JobDone", async () => {
      throw new TryLater(LATER);
    });

    await createOutboxDeliverer({ ...deps, bus }).deliverDue();

    expect(marks()).toEqual([{ name: "event_later", id: ROW, at: LATER.toISOString() }]);
    expect(problems()).toEqual([]);
    expect(errorReporter.captured).toEqual([]);
  });

  it("Given a handler that throws `TryLater`, when the worker runs it, then the row waits and no error is logged as a failure or reported", async () => {
    const { deps, marks, problems, errorReporter } = setup({
      kind: laterKind.name,
      state: "waiting",
      tries: 5,
    });
    const handler = queueHandler(laterKind, async () => {
      throw new TryLater(LATER);
    });

    await createQueueWorker({ ...deps, handlers: [handler] }).runDue();

    expect(marks()).toEqual([{ name: "queue_later", id: ROW, at: LATER.toISOString() }]);
    expect(problems()).toEqual([]);
    expect(errorReporter.captured).toEqual([]);
  });
});
