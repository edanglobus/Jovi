// Spec: agent-os/specs/2026-12-19-0201-tech-canceled-job (B244)
import type { CanceledJob } from "@jovi/shared";
import { describe, expect, it } from "vitest";
import { getCanceledJob } from "./get-canceled-job";
import type { CanceledJobRepo } from "./ports";

const ANN = "0193b6a0-7c00-7000-8000-0000000000a1";
const BUSINESS = "0193b6a0-7c00-7000-8000-00000000000a";
const JOB = "0193b6a0-7c00-7000-8000-0000000000c1";

const canceledJob: CanceledJob = {
  id: JOB,
  number: 1042,
  businessName: "Key Pro",
  jobType: { name: "Car lockout", icon: "car" },
  start: "2026-12-19T19:00:00.000Z",
  canceledAt: "2026-12-19T15:00:00.000Z",
  reason: null,
};

describe("getCanceledJob", () => {
  it("given the owner canceled a tech's job, when the tech reads it, then the canceled job comes back", async () => {
    const repo: CanceledJobRepo = { view: async () => ({ outcome: "found", canceledJob }) };

    const result = await getCanceledJob({ canceled: repo })(ANN, BUSINESS, JOB);

    expect(result).toEqual({ ok: true, value: canceledJob });
  });

  it("given a job that is not canceled, when the tech reads it, then the error is not_found", async () => {
    const repo: CanceledJobRepo = { view: async () => ({ outcome: "not_found" }) };

    const result = await getCanceledJob({ canceled: repo })(ANN, BUSINESS, JOB);

    expect(result).toEqual({ ok: false, error: "not_found" });
  });
});
