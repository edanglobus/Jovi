// Spec: agent-os/specs/2026-12-23-1555-bax-character (B543).
import { describe, expect, it } from "vitest";
import { CHEER_ORDER, CHEER_SHEET } from "./mascot-cheer-order";

describe("the movement after a job is closed", () => {
  it("Given a closed job, then he jumps once, laughs and rests, in under 5 seconds", () => {
    const { jump, laugh, columns, rows, framesPerSecond } = CHEER_SHEET;
    const seconds = CHEER_ORDER.length / framesPerSecond;

    expect(CHEER_ORDER.slice(0, jump)).toEqual([...Array(jump).keys()]);
    expect(CHEER_ORDER.filter((frame) => frame === 10)).toHaveLength(1);
    expect(new Set(CHEER_ORDER).size).toBe(jump + laugh);
    expect(Math.max(...CHEER_ORDER)).toBeLessThan(columns * rows);
    expect(CHEER_ORDER.at(-1)).toBe(jump);
    expect(seconds).toBeLessThan(5);
  });
});
