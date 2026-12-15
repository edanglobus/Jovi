// Spec: agent-os/specs/2026-12-15-1030-job-queue (acceptance "Worker")
import { afterEach, describe, expect, it, vi } from "vitest";
import { createFakeDb } from "./db";
import { createLogger } from "./logger";
import { createFakeErrorReporter } from "./monitoring";
import { createQueueWorker, type QueueItem } from "./queue";

const BUSINESS = "0193b6a0-7c00-7000-8000-00000000000a";
const EXPORT_ID = "0193b6a0-7c00-7000-8000-0000000000e1";

/** A row as `platform.claim_queue` answers it (tries already counted for this run). */
const row = (n: number, tries = 1, kind = "exports.build") => ({
  id: `0193b6a0-7c00-7000-8000-0000000000f${n}`,
  business_id: BUSINESS,
  kind,
  payload: { exportId: EXPORT_ID },
  tries,
  state: "waiting",
  run_at: "2026-12-15T10:40:00.000Z",
});

type Row = ReturnType<typeof row>;
type Handlers = Record<string, (item: QueueItem) => Promise<void>>;

/**
 * A database that claims the given rows once and keeps what the worker marks. queue_failed
 * answers 'parked' at 5 tries, like the SQL, unless `failedAnswer` says otherwise.
 */
function setup(rows: Row[], handlers: Handlers, failedAnswer?: string | null) {
  let claimed = false;
  const db = createFakeDb((text, params) => {
    if (text.includes("claim_queue") && !claimed) {
      claimed = true;
      return rows;
    }
    if (text.includes("queue_failed")) {
      if (failedAnswer !== undefined) return [{ state: failedAnswer }];
      const tries = rows.find((r) => r.id === params[0])?.tries ?? 0;
      return [{ state: tries >= 5 ? "parked" : "waiting" }];
    }
    return [];
  });
  const reporter = createFakeErrorReporter();
  const worker = createQueueWorker({
    db,
    handlers,
    logger: createLogger("fatal"),
    errorReporter: reporter,
  });
  const marks = (word: string) => db.calls.filter((call) => call.text.includes(word));
  return { worker, db, reporter, marks };
}

describe("queue worker", () => {
  it("given a due item with a handler for its kind, when the worker runs, then the handler gets the item and the row is marked done", async () => {
    const seen: QueueItem[] = [];
    const { worker, marks } = setup([row(1)], {
      "exports.build": async (item) => {
        seen.push(item);
      },
    });

    await worker.runDue();

    expect(seen).toEqual([
      {
        id: row(1).id,
        businessId: BUSINESS,
        kind: "exports.build",
        payload: { exportId: EXPORT_ID },
        tries: 1,
      },
    ]);
    expect(marks("queue_done").map((call) => call.params[0])).toEqual([row(1).id]);
    expect(marks("queue_failed")).toHaveLength(0);
  });

  it("given a handler that throws, when the worker runs, then the row is marked failed with the error and the next item still runs", async () => {
    let first = true;
    const { worker, marks } = setup([row(1), row(2)], {
      "exports.build": async () => {
        if (first) {
          first = false;
          throw new Error("sheet too big");
        }
      },
    });

    await worker.runDue();

    const failed = marks("queue_failed");
    expect(failed.map((call) => call.params[0])).toEqual([row(1).id]);
    expect(String(failed[0]?.params[1])).toContain("sheet too big");
    expect(marks("queue_done").map((call) => call.params[0])).toEqual([row(2).id]);
  });

  it('given an item whose kind has no handler, when the worker runs, then the row is marked failed with "no handler" and no other handler runs', async () => {
    const other = vi.fn(async () => undefined);
    const { worker, marks } = setup([row(1, 1, "storage.cleanup")], { "exports.build": other });

    await worker.runDue();

    const failed = marks("queue_failed");
    expect(failed.map((call) => call.params[0])).toEqual([row(1).id]);
    expect(String(failed[0]?.params[1])).toContain("no handler");
    expect(other).not.toHaveBeenCalled();
    expect(marks("queue_done")).toHaveLength(0);
  });

  it("given an item that fails for the 5th time, when `queue_failed` answers `parked`, then the error is reported once with id, kind and business id and no payload value", async () => {
    const { worker, reporter } = setup([row(1, 5)], {
      "exports.build": async () => {
        throw new Error("sheet too big");
      },
    });

    await worker.runDue();

    expect(reporter.captured).toHaveLength(1);
    const report = reporter.captured[0];
    expect(String(report?.error)).toContain("sheet too big");
    expect(Object.values(report?.context ?? {}).sort()).toEqual(
      [row(1).id, "exports.build", BUSINESS].sort(),
    );
    expect(JSON.stringify(report?.context)).not.toContain(EXPORT_ID);
  });

  it("given a late failure on a row that is no longer waiting, when `queue_failed` answers null, then nothing is reported", async () => {
    const { worker, reporter, marks } = setup(
      [row(1, 5)],
      {
        "exports.build": async () => {
          throw new Error("sheet too big");
        },
      },
      null,
    );

    await worker.runDue();

    expect(marks("queue_failed")).toHaveLength(1);
    expect(reporter.captured).toHaveLength(0);
  });

  it("given the claim fails, when the worker runs, then it does not throw and the error is reported", async () => {
    const db = createFakeDb(() => {
      throw new Error("db down");
    });
    const reporter = createFakeErrorReporter();
    const worker = createQueueWorker({
      db,
      handlers: {},
      logger: createLogger("fatal"),
      errorReporter: reporter,
    });

    await expect(worker.runDue()).resolves.toBeUndefined();

    expect(reporter.captured).toHaveLength(1);
    expect(String(reporter.captured[0]?.error)).toContain("db down");
  });
});

describe("queue worker timer", () => {
  afterEach(() => {
    vi.useRealTimers();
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
    const worker = createQueueWorker({
      db: slowDb,
      handlers: {},
      logger: createLogger("fatal"),
      errorReporter: createFakeErrorReporter(),
    });
    const setIntervalSpy = vi.spyOn(globalThis, "setInterval");

    const stop = worker.start(1000);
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
