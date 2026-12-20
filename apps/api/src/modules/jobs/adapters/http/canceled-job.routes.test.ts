// Spec: agent-os/specs/2026-12-19-0201-tech-canceled-job (B244)
import type { ApiError } from "@jovi/shared";
import { describe, expect, it } from "vitest";
import { createApp } from "../../../../app";
import { createFakeDb } from "../../../../platform/db";
import type { Caller } from "../../../../platform/http";
import { createLogger } from "../../../../platform/logger";
import { createFakeErrorReporter } from "../../../../platform/monitoring";

const ANN = "0193b6a0-7c00-7000-8000-0000000000a1";
const BUSINESS = "0193b6a0-7c00-7000-8000-00000000000a";
const OTHER_BUSINESS = "0193b6a0-7c00-7000-8000-00000000000b";
const JOB = "0193b6a0-7c00-7000-8000-0000000000c1";
const OPEN_JOB = "0193b6a0-7c00-7000-8000-0000000000c3";

const callers: Record<string, Caller> = {
  ann: { userId: ANN, businesses: { [BUSINESS]: ["job.accept", "job.update_status"] } },
  viewer: { userId: ANN, businesses: { [BUSINESS]: ["job.view_all"] } },
};

function setup() {
  const db = createFakeDb((_text, params) => [
    {
      answer:
        params[1] === JOB
          ? {
              outcome: "found",
              canceled_job: {
                id: JOB,
                number: 1042,
                business_name: "Key Pro",
                job_type: { name: "Car lockout", icon: "car" },
                start: "2026-12-19T19:00:00+00:00",
                canceled_at: "2026-12-19T15:00:00+00:00",
                reason: "Customer canceled",
              },
            }
          : { outcome: "not_found" },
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
  const get = (job: string, business = BUSINESS, token = "ann") =>
    app.request(`/v1/jobs/${job}/canceled?businessId=${business}`, {
      headers: { authorization: `Bearer ${token}` },
    });
  return { get, db };
}

describe("GET /v1/jobs/{jobId}/canceled", () => {
  it("given the owner canceled a tech's job, when the tech sends GET /v1/jobs/{jobId}/canceled, then the answer is 200 with the canceled job", async () => {
    const { get, db } = setup();

    const response = await get(JOB);

    expect(response.status).toBe(200);
    expect(await response.json()).toEqual({
      canceledJob: {
        id: JOB,
        number: 1042,
        businessName: "Key Pro",
        jobType: { name: "Car lockout", icon: "car" },
        start: "2026-12-19T19:00:00.000Z",
        canceledAt: "2026-12-19T15:00:00.000Z",
        reason: "Customer canceled",
      },
    });
    expect(db.calls[0]).toMatchObject({ userId: ANN, params: [BUSINESS, JOB] });
  });

  it("given a job that is not canceled, or no such job, when the tech asks, then the answer is 404 not_found", async () => {
    const { get } = setup();

    const response = await get(OPEN_JOB);

    expect(response.status).toBe(404);
    expect(((await response.json()) as ApiError).error.code).toBe("not_found");
  });

  it("given a bad job id or business id, when it is sent, then the answer is 400 validation_failed", async () => {
    const { get } = setup();

    const badJob = await get("nope");
    const badBusiness = await get(JOB, "nope");

    expect(badJob.status).toBe(400);
    expect(badBusiness.status).toBe(400);
    expect(((await badJob.json()) as ApiError).error.code).toBe("validation_failed");
  });

  it("given a person of business B, when they ask for business A's canceled job, then the answer is not found (404) and the database is not asked", async () => {
    const { get, db } = setup();

    const response = await get(JOB, OTHER_BUSINESS);

    expect(response.status).toBe(404);
    expect(db.calls).toHaveLength(0);
  });

  it("given someone without job.update_status in the business, when they ask, then it is refused (403 in the API)", async () => {
    const { get, db } = setup();

    const response = await get(JOB, BUSINESS, "viewer");

    expect(response.status).toBe(403);
    expect(((await response.json()) as ApiError).error.code).toBe("permission_denied");
    expect(db.calls).toHaveLength(0);
  });
});
