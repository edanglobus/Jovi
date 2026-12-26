// Spec: agent-os/specs/2026-12-18-1600-undo-job-sent (B233, acceptance "API": outbox delivery).
// Through the module's door, with a fake database that answers like dispatch.pull_back_job.
import { describe, expect, it } from "vitest";
import { createFakeDb } from "../../../platform/db";
import { createMemoryRateLimits } from "../../../platform/rate-limit";
import { createDispatchModule } from "../index";

const OLIVE = "0193b6a0-7c00-7000-8000-0000000000a0";
const BUSINESS = "0193b6a0-7c00-7000-8000-00000000000a";
const JOB = "0193b6a0-7c00-7000-8000-0000000000c1";

const newJobRow = {
  id: JOB,
  number: 1042,
  business_id: BUSINESS,
  customer_id: "0193b6a0-7c00-7000-8000-0000000000f1",
  job_type_id: "0193b6a0-7c00-7000-8000-0000000000e1",
  status: "new",
  tech_id: null,
  address: "1 Main St, Austin",
  scheduled_at: null,
  urgent: false,
  quoted_price_cents: null,
  tax_basis_points: null,
  lead_source: null,
  notes: null,
  custom_fields: {},
  created_at: "2026-12-18T16:00:00.123456+00:00",
  stuck: false,
  duration_minutes: 60,
};

/** The dispatch module over a database that always gives this answer, and an outbox spy. */
function setup(answer: unknown) {
  const db = createFakeDb(() => [{ answer }]);
  const deliverLimits: (number | undefined)[] = [];
  const outbox = {
    deliverDue: async (limit?: number) => {
      deliverLimits.push(limit);
    },
  };
  const dispatch = createDispatchModule({
    db,
    outbox,
    rateLimits: createMemoryRateLimits(),
    publicApiUrl: "https://api.example.com",
  });
  return { dispatch, db, deliverLimits };
}

const request = { businessId: BUSINESS, jobId: JOB };

describe("pullBackJob", () => {
  it("given a job a tech took, when it is pulled back with the tech notified, then the outbox is asked to deliver once", async () => {
    const { dispatch, deliverLimits } = setup({
      outcome: "pulled_back",
      job: newJobRow,
      tech_notified: true,
    });

    const result = await dispatch.pullBackJob(OLIVE, request);

    expect(result).toMatchObject({
      ok: true,
      value: { job: { id: JOB, status: "new", techId: null }, techNotified: true },
    });
    expect(deliverLimits).toHaveLength(1);
  });

  it.each([
    ["pulled back, no one told", { outcome: "pulled_back", job: newJobRow, tech_notified: false }],
    ["unchanged", { outcome: "unchanged", job: newJobRow, tech_notified: false }],
    ["illegal", { outcome: "illegal" }],
    ["not found", { outcome: "not_found" }],
  ])(
    "given a pull-back answered %s, when the use case runs, then the outbox is not asked to deliver",
    async (_name, answer) => {
      const { dispatch, deliverLimits } = setup(answer);

      await dispatch.pullBackJob(OLIVE, request);

      expect(deliverLimits).toEqual([]);
    },
  );

  it("given the database, when a job is pulled back, then dispatch.pull_back_job is called with the business and the job", async () => {
    const { dispatch, db } = setup({ outcome: "not_found" });

    const result = await dispatch.pullBackJob(OLIVE, request);

    expect(result).toEqual({ ok: false, error: { code: "not_found" } });
    const calls = db.calls.filter((call) => call.text.includes("pull_back_job"));
    expect(calls.map((call) => call.params)).toEqual([[BUSINESS, JOB]]);
  });
});
