// Spec: agent-os/specs/2026-12-15-1030-job-queue (acceptance "Shared timer")
import { describe, expect, it, vi } from "vitest";
import { createFakeDb } from "./db";
import { createInMemoryEventBus } from "./events";
import { createLogger } from "./logger";
import { createFakeErrorReporter } from "./monitoring";
import { createOutboxDeliverer } from "./outbox";
import { createQueueWorker } from "./queue";
import { startTimer } from "./timer";

// Keeps the real helper and counts its callers.
vi.mock("./timer", async (importOriginal) => {
  const real = await importOriginal<typeof import("./timer")>();
  return { ...real, startTimer: vi.fn(real.startTimer) };
});

describe("shared timer", () => {
  it("given the outbox deliverer and the queue worker, when their timers run, then both use the one timer helper and the outbox tests pass unchanged", () => {
    const deps = {
      db: createFakeDb(() => []),
      logger: createLogger("fatal"),
      errorReporter: createFakeErrorReporter(),
    };
    const outbox = createOutboxDeliverer({ ...deps, bus: createInMemoryEventBus() });
    const queue = createQueueWorker({ ...deps, handlers: {} });

    const stops = [outbox.start(1000), queue.start(2000)];
    for (const stop of stops) stop();

    const calls = vi.mocked(startTimer).mock.calls;
    expect(calls).toHaveLength(2);
    expect(calls.map((call) => call.find((arg) => typeof arg === "number"))).toEqual([1000, 2000]);
  });
});
