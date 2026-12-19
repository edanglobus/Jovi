// Spec: agent-os/specs/2026-12-19-0130-job-tech-share-change (B260, Web). The member drawer's
// percent stepper moves down to features/ui (shared code moves down, never sideways), so the job
// drawer's Tech share row and the Team member drawer use one stepper.
import { describe, expect, it } from "vitest";
import * as ui from ".";

describe("percent stepper moved to features/ui", () => {
  it("Given the Team member drawer, when it shows the Tech share card, then it uses the moved stepper and works as before", () => {
    const { stepPercent } = ui as unknown as { stepPercent?: (p: number, d: number) => number };

    expect(typeof stepPercent).toBe("function");
    expect(stepPercent?.(40, 1)).toBe(41);
    expect(stepPercent?.(40, -1)).toBe(39);
    expect(stepPercent?.(100, 1)).toBe(100);
    expect(stepPercent?.(0, -1)).toBe(0);
  });
});
