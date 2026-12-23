import { describe, expect, it } from "vitest";
import { frameSteps } from "./frames";

describe("frameSteps", () => {
  it("Given an order of frames on a sheet of 3 columns, then each stands still at its own place until the next", () => {
    const steps = frameSteps([0, 4, 2], 3);

    expect(steps.inputRange).toEqual([0, 0.999, 1, 1.999, 2, 2.999]);
    expect(steps.x).toEqual([0, 0, -1, -1, -2, -2]);
    expect(steps.y).toEqual([0, 0, -1, -1, 0, 0]);
  });
});
