import type { JobWork } from "@jovi/shared";
import { describe, expect, it } from "vitest";
import { getWork } from "./get-work";
import type { JobWorkRepo, WorkOutcome } from "./ports";

const ANN = "0193b6a0-7c00-7000-8000-0000000000a1";
const BUSINESS = "0193b6a0-7c00-7000-8000-00000000000a";
const JOB = "0193b6a0-7c00-7000-8000-0000000000c1";

const work: JobWork = {
  job: {
    id: JOB,
    businessId: BUSINESS,
    customerId: "0193b6a0-7c00-7000-8000-0000000000f1",
    jobTypeId: "0193b6a0-7c00-7000-8000-0000000000e1",
    status: "accepted",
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
  },
  jobType: { name: "Car lockout", icon: "car" },
  customFieldList: [],
  customer: { name: "Carla", phone: "+15551112222", email: null },
};

const repo = (answer: WorkOutcome): JobWorkRepo => ({ view: async () => answer });

describe("getWork", () => {
  it("given the tech's active job, when it is read, then the work view comes back", async () => {
    const result = await getWork({ works: repo({ outcome: "found", work }) })(ANN, BUSINESS, JOB);
    expect(result).toEqual({ ok: true, value: work });
  });

  it("given no such active job, when it is read, then the error is not_found", async () => {
    const result = await getWork({ works: repo({ outcome: "not_found" }) })(ANN, BUSINESS, JOB);
    expect(result).toEqual({ ok: false, error: "not_found" });
  });
});
