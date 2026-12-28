// Spec: agent-os/specs/2026-12-27-2050-notice-facts
import { describe, expect, it } from "vitest";
import { jobPushText } from "./job-push-text";

const job = {
  jobType: "Rekey",
  area: "Austin",
  scheduledAt: "2026-12-28T21:00:00.000Z",
  urgent: true,
  techFirstName: "Dana",
  timeZone: "America/New_York",
};

describe("jobPushText", () => {
  it("Given a job's facts, then the line has them all, with the time in the business's time zone", () => {
    expect(jobPushText(job, "job_not_taken").body).toBe(
      "Rekey · Austin · Dec 28, 4:00 PM · Urgent · Dana",
    );
  });

  it("Given a job for right away with no town, not urgent, read by its tech, then only the work is said", () => {
    const bare = { ...job, area: null, scheduledAt: null, urgent: false, techFirstName: null };

    expect(jobPushText(bare, "job_reminder")).toEqual({ body: "Rekey" });
  });

  // Spec: agent-os/specs/2026-12-27-2000-little-things (B6)
  it("Given what a tech did, then the title says who, and the line doesn't say the name again", () => {
    expect(jobPushText(job, "job_taken")).toEqual({
      title: "Dana took the job",
      body: "Rekey · Austin · Dec 28, 4:00 PM · Urgent",
    });
    // Done: when it was planned would read as when it ended.
    expect(jobPushText(job, "job_closed")).toEqual({
      title: "Dana finished a job",
      body: "Rekey · Austin",
    });
    expect(jobPushText({ ...job, techFirstName: null }, "job_taken")).not.toHaveProperty("title");
  });
});
