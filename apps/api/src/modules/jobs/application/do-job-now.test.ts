// Spec: agent-os/specs/2026-12-26-1930-today-shows-waiting-jobs (B764).
import { describe, expect, it, vi } from "vitest";
import { doJobNow } from "./do-job-now";
import type { JobNowOutcome } from "./ports";

const JOB = { businessId: "b1", jobId: "j1", techId: "t1", allowOverlap: false };

async function run(outcome: JobNowOutcome) {
  const deliverDue = vi.fn(async () => undefined);
  const answer = await doJobNow({ jobs: { doNow: async () => outcome }, outbox: { deliverDue } })(
    "u1",
    JOB,
  );
  return { answer, pushes: deliverDue.mock.calls.length };
}

describe("do a job now", () => {
  it("Given Carlos's job, when an owner does it now, then his push goes out with the answer", async () => {
    const saved = { outcome: "saved", techNotified: true } as const;

    expect(await run(saved)).toEqual({ answer: saved, pushes: 1 });
  });

  it.each<JobNowOutcome>([
    { outcome: "saved", techNotified: false },
    { outcome: "illegal" },
    { outcome: "tech_busy", busyJobIds: ["j2"] },
  ])("Given nobody to tell (%o), then no push goes out", async (outcome) => {
    expect(await run(outcome)).toEqual({ answer: outcome, pushes: 0 });
  });
});
