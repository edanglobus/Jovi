import type { ApiError } from "@jovi/shared";
import { describe, expect, it } from "vitest";
import { createApp } from "../../../../app";
import { createFakeDb } from "../../../../platform/db";
import type { Caller } from "../../../../platform/http";
import { createLogger } from "../../../../platform/logger";
import { createFakeErrorReporter } from "../../../../platform/monitoring";
import { errorTextWithoutId } from "../../../../platform/testing";

const ANN = "0193b6a0-7c00-7000-8000-0000000000a1";
const BUSINESS = "0193b6a0-7c00-7000-8000-00000000000a";
const OTHER_BUSINESS = "0193b6a0-7c00-7000-8000-00000000000b";
const JOB = "0193b6a0-7c00-7000-8000-0000000000c1";
const DANS_JOB = "0193b6a0-7c00-7000-8000-0000000000c3";

/** Holds "1042", as a random request id sometimes does. */
const REQUEST_ID = "0193b6a0-7c00-4000-8000-000000001042";

const callers: Record<string, Caller> = {
  ann: { userId: ANN, businesses: { [BUSINESS]: ["job.accept", "job.update_status"] } },
  viewer: { userId: ANN, businesses: { [BUSINESS]: ["job.view_all"] } },
};

const savedJob = {
  id: JOB,
  business_id: BUSINESS,
  number: 1042,
  customer_id: "0193b6a0-7c00-7000-8000-0000000000f1",
  job_type_id: "0193b6a0-7c00-7000-8000-0000000000e1",
  status: "on_the_way",
  tech_id: ANN,
  address: "1 Main St",
  scheduled_at: null,
  urgent: false,
  quoted_price_cents: null,
  tax_basis_points: null,
  lead_source: null,
  notes: "Gate 42",
  custom_fields: {},
  created_at: "2026-12-14T03:00:00+00:00",
  stuck: false,
  duration_minutes: 60,
};

// Spec: agent-os/specs/2026-12-22-1803-job-custom-fields (B367)
const customFieldList = [
  { key: "car_make", label: "Car make", value: "Honda" },
  { key: "year", label: "Year", value: 2019 },
  { key: "all_keys_lost", label: "All keys lost", value: false },
];

function setup(email: string | null = null) {
  const db = createFakeDb((_text, params) => [
    {
      answer:
        params[1] === JOB
          ? {
              outcome: "found",
              job: savedJob,
              job_type: { name: "Car lockout", icon: "car" },
              custom_field_list: customFieldList,
              is_own_note: true,
              customer_not_told: true,
              will_tell_customer: true,
              customer: { name: "Carla", phone: "+15551112222", email },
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
    app.request(`/v1/jobs/${job}/work?businessId=${business}`, {
      headers: { authorization: `Bearer ${token}`, "x-request-id": REQUEST_ID },
    });
  return { get, db };
}

const errorOf = async (response: Response) => ((await response.json()) as ApiError).error;

describe("GET /v1/jobs/{jobId}/work", () => {
  it("given the tech's own active job, when they read it, then they get 200 with the job, its job type and who to call", async () => {
    const { get, db } = setup();
    const response = await get(JOB);
    expect(response.status).toBe(200);
    expect(await response.json()).toEqual({
      job: expect.objectContaining({ id: JOB, status: "on_the_way", address: "1 Main St" }),
      nextTimeNote: null,
      jobType: { name: "Car lockout", icon: "car" },
      customFieldList,
      isOwnNote: true,
      customerNotTold: true,
      willTellCustomer: true,
      customer: { name: "Carla", phone: "+15551112222", email: null },
    });
    expect(db.calls[0]).toMatchObject({ userId: ANN, params: [BUSINESS, JOB] });
  });

  it("Given a job with custom fields, when its tech reads `getJobWork`, then the answer lists each filled field's label and value in the job type's order", async () => {
    const { get } = setup();

    const response = await get(JOB);

    expect(await response.json()).toMatchObject({ customFieldList });
  });

  it("given a job that is not the tech's own active job, when they read it, then 404 not_found", async () => {
    const { get } = setup();
    const response = await get(DANS_JOB);
    expect(response.status).toBe(404);
    const text = await response.text();
    expect(JSON.parse(text).error.code).toBe("not_found");
    expect(text).not.toMatch(/Carla|\+1555|Main St/);
  });

  it("given a business the caller is not in, when they read a job, then 404 and the database is not asked", async () => {
    const { get, db } = setup();
    const response = await get(JOB, OTHER_BUSINESS);
    expect(response.status).toBe(404);
    expect(db.calls).toHaveLength(0);
  });

  it("given a caller without job.update_status, when they read a job, then 403 permission_denied and the database is not asked", async () => {
    const { get, db } = setup();
    const response = await get(JOB, BUSINESS, "viewer");
    expect(response.status).toBe(403);
    expect((await errorOf(response)).code).toBe("permission_denied");
    expect(db.calls).toHaveLength(0);
  });

  it("given a job id that is not a uuid, when it is read, then 400 validation_failed", async () => {
    const { get } = setup();
    const response = await get("nope");
    expect(response.status).toBe(400);
  });

  // Spec: agent-os/specs/2026-12-15-1630-job-number-everywhere (B185)
  it("given a tech with their own active job, when they open the work view, then the answer's job carries its number", async () => {
    const { get } = setup();

    const response = await get(JOB);

    expect(response.status).toBe(200);
    const answer = (await response.json()) as { job: { number?: number } };
    expect(answer.job.number).toBe(1042);
  });

  it("given a tech, when they ask for the work view of another tech's job, then they get 404 and no number", async () => {
    const { get } = setup();

    const response = await get(DANS_JOB);

    expect(response.status).toBe(404);
    const text = await errorTextWithoutId(response, REQUEST_ID);
    expect(text).not.toMatch(/number|1042/);
  });

  // Spec: agent-os/specs/2026-12-19-0425-customer-email-field (B133, #310)
  it("given a tech who created their own job and its customer has a saved email, when they open the work view, then customer.email is that email", async () => {
    const { get } = setup("dana@example.com");

    const response = await get(JOB);

    expect(response.status).toBe(200);
    const answer = (await response.json()) as { customer: { email?: string | null } };
    expect(answer.customer.email).toBe("dana@example.com");
  });

  it("given a tech working a job the owner created, when they open the work view, then customer.email is null", async () => {
    const { get } = setup(null);

    const response = await get(JOB);

    expect(response.status).toBe(200);
    const answer = (await response.json()) as { customer: Record<string, unknown> };
    expect(answer.customer).toHaveProperty("email", null);
  });
});
