// Spec: agent-os/specs/2026-12-26-1930-job-page-actions (B772, B773)
import { describe, expect, it } from "vitest";
import { jobCopyText } from "./index";

const job = {
  jobType: "Lockout",
  number: 1042,
  scheduledAt: "2026-12-26T16:30:00.000Z",
  timeZone: "America/Chicago",
  name: "Sarah Miller",
  phone: "+15122014410",
  address: "12 Oak St, Austin, TX 78701",
};

describe("jobCopyText", () => {
  it("Given Copy all, then the job's type, number, time, name, phone and address are copied, one per line", () => {
    expect(jobCopyText(job)).toBe(
      [
        "Lockout #1042",
        "Sat, Dec 26, 10:30 AM",
        "Sarah Miller",
        "+15122014410",
        "12 Oak St, Austin, TX 78701",
      ].join("\n"),
    );
  });

  it("Given a job with no time, name, phone or address, then what is missing gives no line", () => {
    const text = jobCopyText({ ...job, scheduledAt: null, name: null, phone: null, address: "" });

    expect(text).toBe("Lockout #1042");
  });
});
