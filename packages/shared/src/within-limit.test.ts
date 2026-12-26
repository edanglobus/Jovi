// Spec: agent-os/specs/2026-12-26-1140-upload-time-limits (B696), "The limit (shared)".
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
