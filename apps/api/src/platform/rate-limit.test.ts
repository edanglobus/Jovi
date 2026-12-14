// Spec: agent-os/specs/2026-12-14-1900-join-rate-limit
import { describe, expect, it } from "vitest";
import { createRateLimiter } from "./rate-limit";

const MINUTE = 60_000;

function setup(limit = 3) {
  let now = 0;
  const limiter = createRateLimiter({ limit, windowMs: MINUTE, now: () => now });
  return { limiter, advance: (ms: number) => (now += ms) };
}

describe("createRateLimiter", () => {
  it("given a limit of 3 in a window, when a key hits 3 times, then the 4th is refused and a different key is still allowed", () => {
    const { limiter } = setup();

    expect([1, 2, 3].map(() => limiter.hit("a"))).toEqual([true, true, true]);
    expect(limiter.hit("a")).toBe(false);
    expect(limiter.hit("b")).toBe(true);
  });

  it("given a refused key, when the window has passed, then it is allowed again", () => {
    const { limiter, advance } = setup(1);
    limiter.hit("a");
    expect(limiter.hit("a")).toBe(false);

    advance(MINUTE);

    expect(limiter.hit("a")).toBe(true);
  });

  it("given a refused key, when its limit is only peeked, then nothing is counted", () => {
    const { limiter } = setup(1);
    limiter.hit("a");

    expect(limiter.isFull("a")).toBe(true);
    expect(limiter.isFull("b")).toBe(false);
    expect(limiter.size()).toBe(1);
  });

  it("given many keys over many windows, when old windows pass, then they are dropped", () => {
    const { limiter, advance } = setup();
    for (let n = 0; n < 500; n++) limiter.hit(`k${n}`);
    expect(limiter.size()).toBe(500);

    advance(2 * MINUTE);
    limiter.hit("fresh");

    expect(limiter.size()).toBe(1);
  });
});
