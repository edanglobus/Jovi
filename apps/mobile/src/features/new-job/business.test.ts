// Spec: agent-os/specs/2026-12-14-1150-create-job-screen ("Which business" decision)
import { describe, expect, it } from "vitest";
import { jobBusinessId } from "./business";

const A = "0193b6a0-7c00-7000-8000-00000000000a";
const B = "0193b6a0-7c00-7000-8000-00000000000b";

describe("jobBusinessId", () => {
  it("Given a person who may create jobs in one business, when New job opens, then that business is used", () => {
    expect(jobBusinessId({ [B]: ["job.accept"], [A]: ["job.create"] })).toBe(A);
  });

  it("Given a person who may create jobs nowhere, when asked, then there is no business and New job is hidden", () => {
    expect(jobBusinessId({ [A]: ["job.accept"] })).toBeNull();
    expect(jobBusinessId({})).toBeNull();
  });

  it("Given two businesses that allow it, when asked, then the same one is picked every time (B80 adds a picker)", () => {
    expect(jobBusinessId({ [B]: ["job.create"], [A]: ["job.create"] })).toBe(A);
  });
});
