import type { Job } from "@jovi/shared";
import { describe, expect, it } from "vitest";
import { moveStatus } from "./move-status";
import type { JobStatusRepo, MoveOutcome } from "./ports";

const ANN = "0193b6a0-7c00-7000-8000-0000000000a1";
const BUSINESS = "0193b6a0-7c00-7000-8000-00000000000a";
const JOB = "0193b6a0-7c00-7000-8000-0000000000c1";

const job: Job = {
  id: JOB,
  businessId: BUSINESS,
  customerId: "0193b6a0-7c00-7000-8000-0000000000f1",
  jobTypeId: "0193b6a0-7c00-7000-8000-0000000000e1",
  status: "on_the_way",
  techId: ANN,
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
  durationMinutes: 60,
};

function fakeRepo(answer: MoveOutcome) {
  const calls: unknown[][] = [];
  const statuses: JobStatusRepo = {
    move: async (...args) => {
      calls.push(args);
      return answer;
    },
  };
  return { statuses, calls };
}

describe("moveStatus", () => {
  it("given a point, when the tech moves the job, then the repo gets it and the job comes back", async () => {
    const { statuses, calls } = fakeRepo({ outcome: "moved", job });
    const location = { lat: 30.27, lng: -97.74, accuracyMeters: 12 };
    const result = await moveStatus({ statuses })(ANN, {
      businessId: BUSINESS,
      jobId: JOB,
      status: "on_the_way",
      location,
      techId: ANN,
    });
    expect(result).toEqual({ ok: true, value: { job } });
    expect(calls).toEqual([[ANN, BUSINESS, JOB, "on_the_way", location, ANN]]);
  });

  it("given no point and no techId, when the tech moves the job, then the repo gets null and no tech to check", async () => {
    const { statuses, calls } = fakeRepo({ outcome: "moved", job });
    await moveStatus({ statuses })(ANN, { businessId: BUSINESS, jobId: JOB, status: "arrived" });
    expect(calls[0]?.slice(4)).toEqual([null, undefined]);
  });

  it.each([
    ["illegal", "illegal_status_change"],
    ["job_tech_changed", "job_tech_changed"],
    ["not_found", "not_found"],
  ] as const)(
    "given the database answers %s, when the tech moves the job, then the error is %s",
    async (outcome, code) => {
      const { statuses } = fakeRepo({ outcome });
      const result = await moveStatus({ statuses })(ANN, {
        businessId: BUSINESS,
        jobId: JOB,
        status: "arrived",
      });
      expect(result).toEqual({ ok: false, error: code });
    },
  );
});
