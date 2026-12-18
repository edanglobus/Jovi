// Spec: agent-os/specs/2026-12-18-2000-web-job-detail (B157)
import type { ApiError } from "@jovi/shared";
import { describe, expect, it } from "vitest";
import { createApp } from "../../../../app";
import { createFakeDb } from "../../../../platform/db";
import type { Caller } from "../../../../platform/http";
import { createLogger } from "../../../../platform/logger";
import { createFakeErrorReporter } from "../../../../platform/monitoring";

const OLIVE = "0193b6a0-7c00-7000-8000-0000000000a0";
const DANI = "0193b6a0-7c00-7000-8000-0000000000a1";
const BUSINESS = "0193b6a0-7c00-7000-8000-00000000000a";
const OTHER_BUSINESS = "0193b6a0-7c00-7000-8000-00000000000b";
const JOB = "0193b6a0-7c00-7000-8000-0000000000c1";
const MISSING_JOB = "0193b6a0-7c00-7000-8000-0000000000c9";

const callers: Record<string, Caller> = {
  owner: { userId: OLIVE, businesses: { [BUSINESS]: ["job.view_all", "customer.view"] } },
  tech: { userId: DANI, businesses: { [BUSINESS]: ["job.accept", "job.update_status"] } },
};

const savedDetail = {
  id: JOB,
  business_id: BUSINESS,
  number: 1043,
  status: "accepted",
  urgent: false,
  scheduled_at: null,
  created_at: "2026-12-18T14:36:00+00:00",
  lead_source: "google",
  job_type: { name: "Water heater repair", icon: "wrench" },
  tech_id: DANI,
  tech_name: "Dani",
  customer: {
    name: "John Reed",
    phone: "+13475550190",
    address: "7101 Shore Rd, Bay Ridge 11209",
    notes: "Has a dog",
  },
  timeline: [
    { from_status: null, to_status: "new", by_name: "Olive", at: "2026-12-18T14:36:00+00:00" },
    {
      from_status: "new",
      to_status: "offered",
      by_name: "Olive",
      at: "2026-12-18T14:36:30.123456+00:00",
    },
    {
      from_status: "offered",
      to_status: "accepted",
      by_name: "Dani",
      at: "2026-12-18T14:40:00+00:00",
    },
  ],
};

function setup() {
  const db = createFakeDb((_text, params) => [
    {
      answer: params[1] === JOB ? { outcome: "found", job: savedDetail } : { outcome: "not_found" },
    },
  ]);
  const app = createApp({
    logger: createLogger("fatal"),
    errorReporter: createFakeErrorReporter(),
    verifyToken: async (token) => {
      const found = callers[token];
      if (!found) throw new Error("unknown test token");
      return found;
    },
    db,
  });
  const get = (job: string, business = BUSINESS, token = "owner") =>
    app.request(`/v1/jobs/${job}?businessId=${business}`, {
      headers: { authorization: `Bearer ${token}` },
    });
  return { get, db };
}

const errorOf = async (response: Response) => ((await response.json()) as ApiError).error;

describe("GET /v1/jobs/{jobId}", () => {
  it("given an owner with job.view_all and customer.view, when they read a job of their business, then they get 200 with the job, its job type, tech name, customer and timeline", async () => {
    const { get, db } = setup();

    const response = await get(JOB);

    expect(response.status).toBe(200);
    expect(await response.json()).toEqual({
      job: {
        id: JOB,
        number: 1043,
        businessId: BUSINESS,
        status: "accepted",
        urgent: false,
        scheduledAt: null,
        createdAt: "2026-12-18T14:36:00.000Z",
        leadSource: "google",
        jobType: { name: "Water heater repair", icon: "wrench" },
        techId: DANI,
        techName: "Dani",
        customer: {
          name: "John Reed",
          phone: "+13475550190",
          address: "7101 Shore Rd, Bay Ridge 11209",
          notes: "Has a dog",
        },
        timeline: [
          { fromStatus: null, toStatus: "new", byName: "Olive", at: "2026-12-18T14:36:00.000Z" },
          {
            fromStatus: "new",
            toStatus: "offered",
            byName: "Olive",
            at: "2026-12-18T14:36:30.123Z",
          },
          {
            fromStatus: "offered",
            toStatus: "accepted",
            byName: "Dani",
            at: "2026-12-18T14:40:00.000Z",
          },
        ],
      },
    });
    expect(db.calls[0]).toMatchObject({ userId: OLIVE, params: [BUSINESS, JOB] });
  });

  it("given a caller without job.view_all, when they read a job, then 403 permission_denied and the database is not asked", async () => {
    const { get, db } = setup();

    const response = await get(JOB, BUSINESS, "tech");

    expect(response.status).toBe(403);
    expect((await errorOf(response)).code).toBe("permission_denied");
    expect(db.calls).toHaveLength(0);
  });

  it("given a business the caller is not in, when they read a job, then 404 and the database is not asked", async () => {
    const { get, db } = setup();

    const response = await get(JOB, OTHER_BUSINESS);

    expect(response.status).toBe(404);
    expect(db.calls).toHaveLength(0);
  });

  it("given no such job in the business, when it is read, then 404 not_found", async () => {
    const { get } = setup();

    const response = await get(MISSING_JOB);

    expect(response.status).toBe(404);
    expect((await errorOf(response)).code).toBe("not_found");
  });

  it("given a job id that is not a uuid, when it is read, then 400 validation_failed", async () => {
    const { get } = setup();

    const response = await get("nope");

    expect(response.status).toBe(400);
    expect((await errorOf(response)).code).toBe("validation_failed");
  });
});
