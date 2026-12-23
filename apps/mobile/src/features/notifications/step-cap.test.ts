// Spec: agent-os/specs/2026-12-23-0009-push-follow-ups (B388)
import { afterEach, describe, expect, it, vi } from "vitest";
import { cappedThen } from "./step-cap";

afterEach(() => {
  vi.useRealTimers();
});

describe("Stop delivery, inside the phone's adapter", () => {
  it("Given turning auto-registration off fails or never ends, when delivery is stopped, then the phone is still unregistered within 1 s and the error is passed on", async () => {
    vi.useFakeTimers();
    const fails = async () => {
      throw new TypeError("no module");
    };
    const stuck = () => new Promise<void>(() => undefined);

    for (const [turnOff, name] of [
      [fails, "TypeError"],
      [stuck, "TimeoutError"],
    ] as const) {
      const unregister = vi.fn(async () => undefined);
      const failed = vi.fn();
      void cappedThen(turnOff, 1000, unregister).catch((error: Error) => failed(error.name));

      await vi.advanceTimersByTimeAsync(1000);

      expect(unregister).toHaveBeenCalledTimes(1);
      expect(failed.mock.calls).toEqual([[name]]);
    }
  });

  it("Given auto-registration on its way off, when delivery is stopped, then the phone is unregistered only after it", async () => {
    const seen: string[] = [];

    await cappedThen(
      async () => {
        await Promise.resolve();
        seen.push("off");
      },
      1000,
      async () => {
        seen.push("unregistered");
      },
    );

    expect(seen).toEqual(["off", "unregistered"]);
  });
});
