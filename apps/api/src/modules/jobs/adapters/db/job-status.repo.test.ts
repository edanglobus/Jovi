import { describe, expect, it } from "vitest";
import { createFakeDb } from "../../../../platform/db";
import { createJobStatusRepo } from "./job-status.repo";

const ANN = "0193b6a0-7c00-7000-8000-0000000000a1";
const BUSINESS = "0193b6a0-7c00-7000-8000-00000000000a";
const JOB = "0193b6a0-7c00-7000-8000-0000000000c1";
const TYPE = "0193b6a0-7c00-7000-8000-0000000000e1";
const CARLA = "0193b6a0-7c00-7000-8000-0000000000f1";

const savedJob = {
  id: JOB,
  number: 1042,
  business_id: BUSINESS,
  customer_id: CARLA,
  job_type_id: TYPE,
  status: "on_the_way",
  tech_id: ANN,
  address: "1 Main St",
  scheduled_at: null,
  urgent: false,
  quoted_price_cents: null,
  tax_basis_points: null,
  lead_source: null,
  notes: null,
  custom_fields: {},
  // Postgres writes timestamptz in jsonb with an offset and microseconds.
  created_at: "2026-12-14T03:00:00.123456+00:00",
  stuck: true,
  duration_minutes: 60,
};

describe("job status repo", () => {
  it("given a point, when the job moves, then move_status runs as the caller with the point and the job is mapped", async () => {
    const db = createFakeDb(() => [{ answer: { outcome: "moved", job: savedJob } }]);
    const answer = await createJobStatusRepo(db).move(
      ANN,
      BUSINESS,
      JOB,
      "on_the_way",
      { lat: 30.27, lng: -97.74, accuracyMeters: 12 },
      undefined,
    );
    expect(db.calls[0]).toMatchObject({
      userId: ANN,
      params: [BUSINESS, JOB, "on_the_way", 30.27, -97.74, 12],
    });
    expect(db.calls[0]?.text).toContain("jobs.move_status($1, $2, $3, $4, $5, $6)");
    expect(answer).toMatchObject({
      outcome: "moved",
      job: { status: "on_the_way", stuck: true, createdAt: "2026-12-14T03:00:00.123Z" },
    });
  });

  it("given no point, when the job moves, then the point params are null", async () => {
    const db = createFakeDb(() => [{ answer: { outcome: "illegal" } }]);
    const answer = await createJobStatusRepo(db).move(
      ANN,
      BUSINESS,
      JOB,
      "arrived",
      null,
      undefined,
    );
    expect(db.calls[0]?.params).toEqual([BUSINESS, JOB, "arrived", null, null, null]);
    expect(answer).toEqual({ outcome: "illegal" });
  });
});
