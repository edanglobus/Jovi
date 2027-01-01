// Spec: agent-os/specs/2026-12-27-2050-notice-facts
import { describe, expect, it } from "vitest";
import { changePushText, jobPushText } from "./job-push-text";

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

// Spec: agent-os/specs/2027-01-01-2030-qa-new-look
describe("changePushText", () => {
  const mine = { ...job, techFirstName: null };
  const line = "Rekey · Austin · Dec 28, 4:00 PM · Urgent";

  it("Given a job given to a tech, edited or canceled, then the title says which, and the line says the job", () => {
    expect(changePushText("assigned", mine)).toEqual({ title: "You have a new job", body: line });
    expect(changePushText("changed", mine)).toEqual({ title: "Your job changed", body: line });
    expect(changePushText("canceled", mine)).toEqual({
      title: "Your job was canceled",
      body: line,
    });
  });

  it("Given the job went to someone else, when its old tech can't see it any more, then the push still says it is gone", () => {
    expect(changePushText("moved", null)).toEqual({
      title: "A job of yours went to someone else",
      body: "Nothing for you to do.",
    });
  });
});
