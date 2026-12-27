// B862. Spec: agent-os/specs/2026-12-27-1325-new-job-notice-words
import { describe, expect, it } from "vitest";
import { plainRow } from "./notifications";

describe("plainRow", () => {
  it('Given a `job_changed` notice, when its row is read, then its words also fit a job the tech just got: "New, changed or canceled job"', () => {
    const row = plainRow({
      id: "01900000-0000-7000-8000-000000000001",
      businessId: "01900000-0000-7000-8000-000000000002",
      category: "job_changed",
      jobId: "01900000-0000-7000-8000-000000000003",
      createdAt: "2026-12-27T13:00:00.000Z",
      readAt: null,
      businessName: "Bright Home",
      jobTitle: "Lockout",
      jobNumber: null,
      amountCents: null,
      exportId: null,
      addedJob: null,
    });

    expect(row.title).toBe("New, changed or canceled job");
  });
});
