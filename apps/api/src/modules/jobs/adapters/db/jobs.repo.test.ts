import type { PhoneE164 } from "@jovi/shared";
import { describe, expect, it } from "vitest";
import { createFakeDb } from "../../../../platform/db";
import { createJobsRepo, jobRow } from "./jobs.repo";

const OLIVE = "0193b6a0-7c00-7000-8000-0000000000a0";
const BUSINESS = "0193b6a0-7c00-7000-8000-00000000000a";
const JOB = "0193b6a0-7c00-7000-8000-0000000000c1";
const TYPE = "0193b6a0-7c00-7000-8000-0000000000e1";
const CARLA = "0193b6a0-7c00-7000-8000-0000000000f1";
const quiet = { warn: () => undefined };

const savedJob = {
  id: JOB,
  business_id: BUSINESS,
  number: 1001,
  customer_id: CARLA,
  job_type_id: TYPE,
  status: "new",
  tech_id: null,
  address: "1 Main St",
  // Postgres writes timestamptz in jsonb with an offset and microseconds.
  scheduled_at: "2026-12-14T15:00:00+00:00",
  urgent: true,
  quoted_price_cents: 15000,
  tax_basis_points: null,
  lead_source: "google",
  notes: "Gate 42",
  custom_fields: { car_make: "Honda" },
  created_at: "2026-12-13T22:30:00.123456+00:00",
  stuck: false,
  duration_minutes: 60,
};
const savedCustomer = {
  id: CARLA,
  business_id: BUSINESS,
  phone: "+15551234567",
  name: "Carla",
  last_address: "1 Main St",
  job_count: 1,
  email: null,
  company: null,
  properties: [],
};
const row = {
  id: JOB,
  businessId: BUSINESS,
  phone: "+15551234567" as PhoneE164,
  address: "1 Main St",
  jobTypeId: TYPE,
  urgent: true,
  customFields: { car_make: "Honda" },
  allowOpenJob: false,
};

describe("jobs repo", () => {
  it("given a job, when it is created, then create_job runs as the caller and the answer is mapped to UTC ISO times", async () => {
    const db = createFakeDb(() => [
      { answer: { outcome: "created", job: savedJob, customer: savedCustomer } },
    ]);
    const answer = await createJobsRepo(db, quiet).create(OLIVE, row);
    expect(answer).toEqual({
      outcome: "created",
      job: {
        id: JOB,
        businessId: BUSINESS,
        number: 1001,
        customerId: CARLA,
        jobTypeId: TYPE,
        status: "new",
        techId: null,
        address: "1 Main St",
        scheduledAt: "2026-12-14T15:00:00.000Z",
        urgent: true,
        quotedPriceCents: 15000,
        taxBasisPoints: null,
        leadSource: "google",
        notes: "Gate 42",
        customFields: { car_make: "Honda" },
        createdAt: "2026-12-13T22:30:00.123Z",
        stuck: false,
        durationMinutes: 60,
      },
      customer: {
        id: CARLA,
        businessId: BUSINESS,
        phone: "+15551234567",
        name: "Carla",
        pastJobCount: 1,
        email: null,
        company: null,
        properties: [],
        lastAddress: "1 Main St",
      },
    });
    expect(db.calls[0]?.userId).toBe(OLIVE);
    expect(db.calls[0]?.text).toContain("jobs.create_job(");
    expect(db.calls[0]?.params).toEqual([
      JOB,
      BUSINESS,
      "+15551234567",
      null,
      "1 Main St",
      TYPE,
      null,
      true,
      null,
      null,
      null,
      JSON.stringify({ car_make: "Honda" }),
      false,
      // No length sent: the database takes the job type's.
      null,
      // No tax rate sent.
      null,
    ]);
  });

  it("given an open job, when it is created, then the open job ids come back", async () => {
    const db = createFakeDb(() => [
      { answer: { outcome: "open_job_exists", open_job_ids: [JOB] } },
    ]);
    expect(await createJobsRepo(db, quiet).create(OLIVE, row)).toEqual({
      outcome: "open_job_exists",
      openJobIds: [JOB],
    });
  });

  it("given a new job with customerEmail, when save_customer_email answers not_found, then the job is still created and a warn without the email is logged", async () => {
    const db = createFakeDb((text) =>
      text.includes("save_customer_email")
        ? [{ answer: { outcome: "not_found" } }]
        : [{ answer: { outcome: "created", job: savedJob, customer: savedCustomer } }],
    );
    const warns: unknown[][] = [];
    const logger = { warn: (...args: unknown[]) => void warns.push(args) };
    const answer = await createJobsRepo(db, logger).create(OLIVE, {
      ...row,
      customerEmail: "carla@example.com",
    });
    expect(answer).toMatchObject({ outcome: "created", customer: { id: CARLA, email: null } });
    expect(db.calls[1]?.params).toEqual([BUSINESS, JOB, "carla@example.com"]);
    expect(warns).toHaveLength(1);
    expect(JSON.stringify(warns)).not.toContain("carla@example.com");
  });

  it("given a job type, when its fields are read, then a missing one is null", async () => {
    const fields = [{ key: "car_make", label: "Car make", type: "text", required: true }];
    const found = createFakeDb(() => [{ answer: { outcome: "found", fields } }]);
    const missing = createFakeDb(() => [{ answer: { outcome: "not_found" } }]);
    expect(await createJobsRepo(found, quiet).jobTypeFields(OLIVE, BUSINESS, TYPE)).toEqual(fields);
    expect(await createJobsRepo(missing, quiet).jobTypeFields(OLIVE, BUSINESS, TYPE)).toBeNull();
    expect(found.calls[0]?.params).toEqual([BUSINESS, TYPE]);
  });

  // Spec: agent-os/specs/2026-12-15-2100-edit-job-types (B112)
  it("given a job and its type, when the fields are read for an edit, then jobs.job_type_for_edit answers them and a missing one is null", async () => {
    const fields = [{ key: "car_make", label: "Car make", type: "text", required: true }];
    const found = createFakeDb(() => [{ answer: { outcome: "found", fields } }]);
    const missing = createFakeDb(() => [{ answer: { outcome: "not_found" } }]);
    const repo = createJobsRepo(found, quiet);
    expect(await repo.jobTypeFieldsForEdit(OLIVE, BUSINESS, JOB, TYPE)).toEqual(fields);
    expect(
      await createJobsRepo(missing, quiet).jobTypeFieldsForEdit(OLIVE, BUSINESS, JOB, TYPE),
    ).toBeNull();
    expect(found.calls[0]?.text).toBe("select jobs.job_type_for_edit($1, $2, $3) as answer");
    expect(found.calls[0]?.params).toEqual([BUSINESS, JOB, TYPE]);
  });
});

// Spec: agent-os/specs/2026-12-15-1630-job-number-everywhere (B185). Dispatch answers read jobs
// through jobRow too, so this covers send offers, assign and accept on the API side.
describe("jobRow", () => {
  it("given a jobs.job_answer row, when the API reads it with jobRow, then the job carries its number", () => {
    const answerRow = { ...savedJob, number: 1042 };

    const job = jobRow.parse(answerRow);

    expect(job).toMatchObject({ id: JOB, number: 1042 });
  });
});
