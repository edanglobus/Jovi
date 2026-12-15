import type { Job } from "@jovi/shared";
import { describe, expect, it } from "vitest";
import { cancelJob } from "./cancel-job";
import type { CancelOutcome, JobCancelRepo } from "./ports";

const OLIVE = "0193b6a0-7c00-7000-8000-0000000000a0";
const BUSINESS = "0193b6a0-7c00-7000-8000-00000000000a";
const JOB = "0193b6a0-7c00-7000-8000-0000000000c1";

const job: Job = {
  id: JOB,
  businessId: BUSINESS,
  customerId: "0193b6a0-7c00-7000-8000-0000000000f1",
  jobTypeId: "0193b6a0-7c00-7000-8000-0000000000e1",
  status: "canceled",
  techId: null,
  address: "1 Main St",
  scheduledAt: null,
  urgent: false,
  quotedPriceCents: null,
  leadSource: null,
  notes: null,
  customFields: {},
  createdAt: "2026-12-14T03:00:00.000Z",
  number: 1001,
  stuck: false,
};

function setup(answer: CancelOutcome) {
  const calls: unknown[][] = [];
  const cancels: JobCancelRepo = {
    cancel: async (...args) => {
      calls.push(args);
      return answer;
    },
  };
  return { run: cancelJob({ cancels }), calls };
}

const input = { businessId: BUSINESS, jobId: JOB, reason: "Customer found keys" };

describe("cancelJob", () => {
  it("given a new or offered job, when it is canceled, then the canceled job comes back and the reason reaches the database", async () => {
    const { run, calls } = setup({ outcome: "canceled", job });
    expect(await run(OLIVE, input)).toEqual({ ok: true, value: { job } });
    expect(calls).toEqual([[OLIVE, BUSINESS, JOB, "Customer found keys"]]);
  });

  it("given a taken job, when it is canceled, then the answer is illegal_status_change", async () => {
    const { run } = setup({ outcome: "illegal" });
    expect(await run(OLIVE, input)).toEqual({ ok: false, error: "illegal_status_change" });
  });

  it("given no such job, when it is canceled, then the answer is not_found", async () => {
    const { run } = setup({ outcome: "not_found" });
    expect(await run(OLIVE, input)).toEqual({ ok: false, error: "not_found" });
  });
});
