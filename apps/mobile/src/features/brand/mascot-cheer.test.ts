// Spec: agent-os/specs/2026-12-23-1555-bax-character (B543).
import { describe, expect, it } from "vitest";
import { CHEER_ORDER, CHEER_SHEET } from "./mascot-cheer-order";

describe("the movement after a job is closed", () => {
  it("Given a closed job, then he jumps once, laughs and rests, in under 5 seconds", () => {
    const { jump, laugh, columns, rows, framesPerSecond } = CHEER_SHEET;
    const seconds = CHEER_ORDER.length / framesPerSecond;

    expect(CHEER_ORDER).toHaveLength(22 + 3 * 8 * 2 + 1);
    expect(CHEER_ORDER.slice(0, jump.length)).toEqual(jump);
    expect(jump).toEqual([...jump].sort((a, b) => a - b));
    // The highest point of the jump comes once.
    expect(CHEER_ORDER.filter((frame) => frame === 9)).toHaveLength(1);
    expect([...new Set(CHEER_ORDER)].sort((a, b) => a - b)).toEqual([...Array(27).keys()]);
    expect(Math.max(...CHEER_ORDER)).toBeLessThan(columns * rows);
    expect(CHEER_ORDER.at(-1)).toBe(laugh[0]);
    expect(seconds).toBeLessThan(5);
  });
});
