import { afterEach, describe, expect, it, vi } from "vitest";
import { doublePress } from "./double-press";

afterEach(() => void vi.useRealTimers());

describe("doublePress", () => {
  it("Given a step just done, then a press on the same job right after it is the same double press", () => {
    vi.useFakeTimers();
    const presses = doublePress();
    expect(presses.isSecond("a")).toBe(false);
    presses.stepDone("a");
    vi.advanceTimersByTime(300);
    expect(presses.isSecond("a")).toBe(true);
    expect(presses.isSecond("b")).toBe(false);
    vi.advanceTimersByTime(400);
    expect(presses.isSecond("a")).toBe(false);
  });
});
