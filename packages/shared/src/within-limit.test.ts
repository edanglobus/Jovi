// Spec: agent-os/specs/2026-12-26-1140-upload-time-limits (B696), "The limit (shared)".
import { getEventListeners } from "node:events";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { NoAnswerInTime, stopAfter, uploadLimitMs } from "./within-limit";

beforeEach(() => {
  vi.useFakeTimers();
});
afterEach(() => {
  vi.useRealTimers();
});

const never = () => new Promise<never>(() => undefined);

describe("the limit of an upload", () => {
  it.each([
    [0, 35_000],
    [500_000, 97_500],
    [2_000_000, 285_000],
  ])(
    "Given a file of any size (%i bytes), when its limit is asked, then it is 35 s and 1 s more for each 8 KB",
    (bytes, limitMs) => {
      expect(uploadLimitMs(bytes)).toBe(limitMs);
    },
  );
});

describe("work that is stopped at its limit", () => {
  it("Given work that never ends, when its limit is over, then it fails with `NoAnswerInTime` and its request is stopped", async () => {
    let signal: AbortSignal | undefined;
    const end = stopAfter(1000, (given) => {
      signal = given;
      return never();
    }).catch((error: unknown) => error);

    await vi.advanceTimersByTimeAsync(999);
    expect(signal?.aborted).toBe(false);
    await vi.advanceTimersByTimeAsync(1);

    expect(await end).toBeInstanceOf(NoAnswerInTime);
    expect(signal?.aborted).toBe(true);
  });

  it("Given work that ends or fails in time, then its own end comes, no timer is left and a good answer is not stopped", async () => {
    const down = new TypeError("Network request failed");
    let signal: AbortSignal | undefined;

    const good = await stopAfter(1000, async (given) => {
      signal = given;
      return "answer";
    });
    const bad = await stopAfter(1000, async () => {
      throw down;
    }).catch((error: unknown) => error);

    expect(good).toBe("answer");
    expect(signal?.aborted).toBe(false);
    expect(bad).toBe(down);
    expect(vi.getTimerCount()).toBe(0);
  });
});

// Spec: agent-os/specs/2026-12-26-1515-lost-answer-sign-up (B732), "A caller's stop signal".
describe("a request its caller can stop too", () => {
  /** Hangs until its signal stops it, as `fetch` does. */
  const hanging = (signal: AbortSignal) =>
    new Promise<never>((_, reject) => {
      const stop = () => reject(new DOMException("Stopped", "AbortError"));
      if (signal.aborted) stop();
      signal.addEventListener("abort", stop);
    });

  /** Starts a request with a limit of 1 s and the caller's signal. */
  function start(caller: AbortSignal, work: (signal: AbortSignal) => Promise<unknown> = hanging) {
    const request = { signal: undefined as AbortSignal | undefined };
    const end = stopAfter(
      1000,
      (signal) => {
        request.signal = signal;
        return work(signal);
      },
      caller,
    ).catch((error: unknown) => error);
    return { request, end };
  }

  it.each(["before", "after"])(
    "Given a request with a limit and a caller's signal, when the caller stops it, %s it starts, then the request is stopped",
    async (when) => {
      const caller = new AbortController();
      if (when === "before") caller.abort();

      const { request } = start(caller.signal);
      await vi.advanceTimersByTimeAsync(500);
      caller.abort();

      expect(request.signal?.aborted).toBe(true);
    },
  );

  it("Given a request with a limit and a caller's signal, when its limit is over, then the request is stopped and the caller's signal is not", async () => {
    const caller = new AbortController();
    const { request, end } = start(caller.signal);

    await vi.advanceTimersByTimeAsync(999);
    expect(request.signal?.aborted).toBe(false);
    await vi.advanceTimersByTimeAsync(1);

    expect(await end).toBeInstanceOf(NoAnswerInTime);
    expect(request.signal?.aborted).toBe(true);
    expect(caller.signal.aborted).toBe(false);
  });

  const answersIn = (ms: number, isGood: boolean) => () =>
    new Promise((resolve, reject) => {
      setTimeout(() => (isGood ? resolve("answer") : reject(new TypeError("Failed"))), ms);
    });

  it.each([
    ["with an answer", answersIn(500, true), false],
    ["with a failure", answersIn(500, false), false],
    ["at its limit", hanging, false],
    ["as its caller stopped it", hanging, true],
  ])(
    "Given a request with a caller's signal that ended (%s), then no listener is left on that signal",
    async (_name, work, isStopped) => {
      const caller = new AbortController();
      const listeners = () => getEventListeners(caller.signal, "abort").length;

      const { end } = start(caller.signal, work);
      const onItsWay = listeners();
      if (isStopped) caller.abort();
      await vi.advanceTimersByTimeAsync(1000);
      await end;

      expect(onItsWay).toBeGreaterThan(0);
      expect(listeners()).toBe(0);
    },
  );
});
