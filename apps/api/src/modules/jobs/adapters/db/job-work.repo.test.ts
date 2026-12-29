import { describe, expect, it } from "vitest";
import { createFakeDb } from "../../../../platform/db";
import { createJobWorkRepo } from "./job-work.repo";

const ANN = "0193b6a0-7c00-7000-8000-0000000000a1";
const BUSINESS = "0193b6a0-7c00-7000-8000-00000000000a";
const JOB = "0193b6a0-7c00-7000-8000-0000000000c1";

const savedJob = {
  id: JOB,
  number: 1042,
  business_id: BUSINESS,
  customer_id: "0193b6a0-7c00-7000-8000-0000000000f1",
  job_type_id: "0193b6a0-7c00-7000-8000-0000000000e1",
  status: "accepted",
  tech_id: ANN,
  address: "1 Main St",
  scheduled_at: null,
  urgent: true,
  quoted_price_cents: null,
  tax_basis_points: null,
  lead_source: null,
  notes: null,
  custom_fields: {},
  created_at: "2026-12-14T03:00:00.123456+00:00",
  stuck: false,
  duration_minutes: 60,
};

describe("job work repo", () => {
  it("given the tech's active job, when it is read, then work_view runs as the caller and the job, job type and contact are mapped", async () => {
    const db = createFakeDb(() => [
      {
        answer: {
          outcome: "found",
          job: savedJob,
          job_type: { name: "Car lockout", icon: "car" },
          custom_field_list: [{ key: "car_make", label: "Car make", value: "Honda" }],
          is_own_note: true,
          customer_not_told: true,
          customer: { name: "Carla", phone: "+15551112222", email: "carla@example.com" },
        },
        note: {
          id: JOB,
          text: "Side gate sticks",
          at: "2026-12-13T03:00:00.5+00:00",
          by_name: "Dan",
          is_mine: false,
        },
        times: [{ to: "accepted", at: "2026-12-14T03:10:00.5+00:00" }],
      },
    ]);
    const answer = await createJobWorkRepo(db).view(ANN, BUSINESS, JOB);
    expect(db.calls[0]).toMatchObject({ userId: ANN, params: [BUSINESS, JOB] });
    expect(db.calls[0]?.text).toContain("jobs.work_view($1, $2)");
    expect(answer).toEqual({
      outcome: "found",
      work: {
        job: expect.objectContaining({
          id: JOB,
          urgent: true,
          createdAt: "2026-12-14T03:00:00.123Z",
        }),
        jobType: { name: "Car lockout", icon: "car" },
        customFieldList: [{ key: "car_make", label: "Car make", value: "Honda" }],
        isOwnNote: true,
        customerNotTold: true,
        customer: { name: "Carla", phone: "+15551112222", email: "carla@example.com" },
        nextTimeNote: {
          id: JOB,
          text: "Side gate sticks",
          at: "2026-12-13T03:00:00.500Z",
          byName: "Dan",
          isMine: false,
        },
        stepTimes: [{ to: "accepted", at: "2026-12-14T03:10:00.500Z" }],
      },
    });
  });

  it("given no such active job, when it is read, then the answer is not found", async () => {
    const db = createFakeDb(() => [{ answer: { outcome: "not_found" } }]);
    expect(await createJobWorkRepo(db).view(ANN, BUSINESS, JOB)).toEqual({ outcome: "not_found" });
  });
});
