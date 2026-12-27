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
    expect(jobPushText(job).body).toBe("Rekey · Austin · Dec 28, 4:00 PM · Urgent · Dana");
  });

  it("Given a job for right away with no town, not urgent, read by its tech, then only the work is said", () => {
    const bare = { ...job, area: null, scheduledAt: null, urgent: false, techFirstName: null };

    expect(jobPushText(bare)).toEqual({ body: "Rekey" });
  });
});
