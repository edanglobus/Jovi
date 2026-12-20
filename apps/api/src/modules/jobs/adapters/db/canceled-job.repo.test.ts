// Spec: agent-os/specs/2026-12-19-0201-tech-canceled-job (B244)
import { describe, expect, it } from "vitest";
import { createFakeDb } from "../../../../platform/db";
import { createCanceledJobRepo } from "./canceled-job.repo";

const ANN = "0193b6a0-7c00-7000-8000-0000000000a1";
const BUSINESS = "0193b6a0-7c00-7000-8000-00000000000a";
const JOB = "0193b6a0-7c00-7000-8000-0000000000c1";

describe("canceled job repo", () => {
  it("given the owner canceled a tech's job, when it is read, then canceled_view runs as the caller and the answer is mapped", async () => {
    const db = createFakeDb(() => [
      {
        answer: {
          outcome: "found",
          canceled_job: {
            id: JOB,
            number: 1042,
            business_name: "Key Pro",
            job_type: { name: "Car lockout", icon: "car" },
            start: "2026-12-19T19:00:00.123456+00:00",
            canceled_at: "2026-12-19T15:00:00+00:00",
            reason: null,
          },
        },
      },
    ]);

    const answer = await createCanceledJobRepo(db).view(ANN, BUSINESS, JOB);

    expect(db.calls[0]).toMatchObject({ userId: ANN, params: [BUSINESS, JOB] });
    expect(db.calls[0]?.text).toContain("jobs.canceled_view($1, $2)");
    expect(answer).toEqual({
      outcome: "found",
      canceledJob: {
        id: JOB,
        number: 1042,
        businessName: "Key Pro",
        jobType: { name: "Car lockout", icon: "car" },
        start: "2026-12-19T19:00:00.123Z",
        canceledAt: "2026-12-19T15:00:00.000Z",
        reason: null,
      },
    });
  });

  it("given a job that is not canceled, when it is read, then the answer is not found", async () => {
    const db = createFakeDb(() => [{ answer: { outcome: "not_found" } }]);

    expect(await createCanceledJobRepo(db).view(ANN, BUSINESS, JOB)).toEqual({
      outcome: "not_found",
    });
  });
});
