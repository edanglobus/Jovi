import type { Job } from "@jovi/shared";
import { describe, expect, it } from "vitest";
import { cancelJob } from "./cancel-job";
import type { CancelOutcome, JobCancelRepo } from "./ports";

const OLIVE = "0193b6a0-7c00-7000-8000-0000000000a0";
const BUSINESS = "0193b6a0-7c00-7000-8000-00000000000a";
const JOB = "0193b6a0-7c00-7000-8000-0000000000c1";

const job: Job = {
  id: JOB,
  businessId: BUSINESS,
  customerId: "0193b6a0-7c00-7000-8000-0000000000f1",
  jobTypeId: "0193b6a0-7c00-7000-8000-0000000000e1",
  status: "canceled",
  techId: null,
  address: "1 Main St",
  scheduledAt: null,
  urgent: false,
  quotedPriceCents: null,
  leadSource: null,
  notes: null,
  customFields: {},
  createdAt: "2026-12-14T03:00:00.000Z",
  number: 1001,
  stuck: false,
  durationMinutes: 60,
};

function setup(answer: CancelOutcome) {
  const calls: unknown[][] = [];
  const deliverLimits: (number | undefined)[] = [];
  const cancels: JobCancelRepo = {
    cancel: async (...args) => {
      calls.push(args);
      return answer;
    },
  };
  const outbox = {
    deliverDue: async (limit?: number) => {
      deliverLimits.push(limit);
    },
  };
  return { run: cancelJob({ cancels, outbox }), calls, deliverLimits };
}

const input = { businessId: BUSINESS, jobId: JOB, reason: "Customer found keys" };

describe("cancelJob", () => {
  it("given a new or offered job, when it is canceled, then the canceled job comes back with techNotified false and the reason reaches the database", async () => {
    const { run, calls } = setup({
      outcome: "canceled",
      job,
      techNotified: false,
      offersNotified: 0,
    });

    const answer = await run(OLIVE, input);

    expect(answer).toEqual({ ok: true, value: { job, techNotified: false } });
    expect(calls).toEqual([[OLIVE, BUSINESS, JOB, "Customer found keys"]]);
  });

  it("given a done job, when it is canceled, then the answer is illegal_status_change", async () => {
    const { run } = setup({ outcome: "illegal" });
    expect(await run(OLIVE, input)).toEqual({ ok: false, error: "illegal_status_change" });
  });

  it("given no such job, when it is canceled, then the answer is not_found", async () => {
    const { run } = setup({ outcome: "not_found" });
    expect(await run(OLIVE, input)).toEqual({ ok: false, error: "not_found" });
  });

  // Spec: agent-os/specs/2026-12-15-1700-cancel-taken-job (B108)
  it("given a cancel answered with the tech notified, when the use case runs, then it asks the outbox to deliver once (5 rows) and answers techNotified true", async () => {
    const taken: Job = { ...job, techId: "0193b6a0-7c00-7000-8000-0000000000a1" };
    const { run, deliverLimits } = setup({
      outcome: "canceled",
      job: taken,
      techNotified: true,
      offersNotified: 0,
    });

    const answer = await run(OLIVE, input);

    expect(answer).toEqual({ ok: true, value: { job: taken, techNotified: true } });
    expect(deliverLimits).toEqual([5]);
  });

  it("given a cancel answered not notified, illegal or not found, when the use case runs, then it does not ask the outbox", async () => {
    const answers: CancelOutcome[] = [
      { outcome: "canceled", job, techNotified: false, offersNotified: 0 },
      { outcome: "illegal" },
      { outcome: "not_found" },
    ];

    const asked = await Promise.all(
      answers.map(async (answer) => {
        const { run, deliverLimits } = setup(answer);
        await run(OLIVE, input);
        return deliverLimits;
      }),
    );

    expect(asked).toEqual([[], [], []]);
  });

  // Spec: agent-os/specs/2026-12-18-1900-cancel-tells-offered (B219)
  it("given a cancel answered with offers notified, when the use case runs, then it asks the outbox to deliver once (5 rows) and the answer is unchanged", async () => {
    const { run, deliverLimits } = setup({
      outcome: "canceled",
      job,
      techNotified: false,
      offersNotified: 2,
    });

    const answer = await run(OLIVE, input);

    expect(answer).toEqual({ ok: true, value: { job, techNotified: false } });
    expect(deliverLimits).toEqual([5]);
  });
});
