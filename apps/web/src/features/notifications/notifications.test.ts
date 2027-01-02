// B862. Spec: agent-os/specs/2026-12-27-1325-new-job-notice-words

import type { JobChange } from "@jovi/shared";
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

  // Spec: agent-os/specs/2027-01-01-2030-qa-new-look (B993)
  it("Given a notice about my job that says what happened, then its title is that", () => {
    const title = (jobChange: JobChange) =>
      plainRow({
        id: "01900000-0000-7000-8000-000000000001",
        businessId: "01900000-0000-7000-8000-000000000002",
        category: "job_changed",
        jobId: "01900000-0000-7000-8000-000000000003",
        createdAt: "2026-12-27T13:00:00.000Z",
        readAt: null,
        businessName: "Bright Home",
        jobTitle: null,
        jobNumber: null,
        amountCents: null,
        exportId: null,
        addedJob: null,
        jobChange,
      }).title;

    expect(title("assigned")).toBe("You have a new job");
    expect(title("moved")).toBe("A job was taken off your list");
    expect(title("canceled")).toBe("Your job was canceled");
    expect(title("changed")).toBe("Your job changed");
  });

  // Spec: agent-os/specs/2026-12-27-2000-little-things (B5, B6)
  it("Given what a tech did, when its row is read, then the title names them and the line says which job", () => {
    const row = plainRow({
      id: "01900000-0000-7000-8000-000000000001",
      businessId: "01900000-0000-7000-8000-000000000002",
      category: "job_taken",
      jobId: "01900000-0000-7000-8000-000000000003",
      createdAt: "2026-12-27T13:00:00.000Z",
      readAt: null,
      businessName: "Bright Home",
      jobTitle: "Rekey",
      jobNumber: null,
      amountCents: null,
      exportId: null,
      addedJob: null,
      job: { area: "Austin", scheduledAt: null, urgent: true, techFirstName: "Dana" },
    });

    expect(row).toMatchObject({ title: "Dana took the job", line: "Rekey, Austin, Urgent" });
  });

  // Spec: agent-os/specs/2027-01-02-0800-built-app-review (B1016)
  it("Given a new job in the new look, then the title says the work and the line only when it is", () => {
    const row = plainRow(
      {
        id: "01900000-0000-7000-8000-000000000001",
        businessId: "01900000-0000-7000-8000-000000000002",
        category: "job_changed",
        jobId: "01900000-0000-7000-8000-000000000003",
        createdAt: "2026-12-27T13:00:00.000Z",
        readAt: null,
        businessName: "Bright Home",
        jobTitle: "Rekey",
        jobNumber: null,
        amountCents: null,
        exportId: null,
        addedJob: null,
        jobChange: "assigned",
        job: {
          area: "Austin",
          scheduledAt: "2026-12-28T20:00:00.000Z",
          urgent: false,
          techFirstName: null,
        },
      },
      false,
      "America/Chicago",
      true,
      new Date("2026-12-27T13:05:00.000Z"),
    );

    expect(row).toMatchObject({ title: "New job: rekey", line: "Tomorrow, 2:00 PM" });
  });
});
