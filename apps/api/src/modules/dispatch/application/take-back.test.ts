// Spec: agent-os/specs/2026-12-15-1947-take-back-job (B109, acceptance "API": outbox delivery),
// agent-os/specs/2026-12-18-1800-take-back-any-status (B234: the new tech told).
// Through the module's door, with a fake database that answers like dispatch.take_back_job.
import { describe, expect, it } from "vitest";
import { createFakeDb } from "../../../platform/db";
import { createMemoryRateLimits } from "../../../platform/rate-limit";
import { createDispatchModule } from "../index";

const OLIVE = "0193b6a0-7c00-7000-8000-0000000000a0";
const ANN = "0193b6a0-7c00-7000-8000-0000000000a1";
const DAN = "0193b6a0-7c00-7000-8000-0000000000a3";
const BUSINESS = "0193b6a0-7c00-7000-8000-00000000000a";
const JOB = "0193b6a0-7c00-7000-8000-0000000000c1";
const OTHER_JOB = "0193b6a0-7c00-7000-8000-0000000000c2";

const jobRow = (status: string, techId: string | null) => ({
  id: JOB,
  number: 1042,
  business_id: BUSINESS,
  customer_id: "0193b6a0-7c00-7000-8000-0000000000f1",
  job_type_id: "0193b6a0-7c00-7000-8000-0000000000e1",
  status,
  tech_id: techId,
  address: "1 Main St, Austin",
  scheduled_at: null,
  urgent: false,
  quoted_price_cents: null,
  tax_basis_points: null,
  lead_source: null,
  notes: null,
  custom_fields: {},
  created_at: "2026-12-15T19:00:00.123456+00:00",
  stuck: false,
  duration_minutes: 60,
});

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

const toUnassigned = { businessId: BUSINESS, jobId: JOB, allowOverlap: false };

describe("takeBackJob", () => {
  it("given a take-back answered with the tech notified, when the use case runs, then it asks the outbox to deliver once", async () => {
    const { dispatch, deliverLimits } = setup({
      outcome: "taken_back",
      job: jobRow("new", null),
      tech_notified: true,
      new_tech_notified: false,
    });

    const result = await dispatch.takeBackJob(OLIVE, toUnassigned);

    expect(result).toMatchObject({
      ok: true,
      value: { job: { id: JOB, status: "new", techId: null }, techNotified: true },
    });
    expect(deliverLimits).toHaveLength(1);
  });

  it.each([
    [
      "unchanged",
      {
        outcome: "unchanged",
        job: jobRow("accepted", ANN),
        tech_notified: false,
        new_tech_notified: false,
      },
    ],
    ["illegal", { outcome: "illegal" }],
    ["busy", { outcome: "tech_busy", busy_job_ids: [OTHER_JOB] }],
    ["bad tech", { outcome: "bad_tech" }],
    ["not found", { outcome: "not_found" }],
  ])(
    "given a take-back answered %s, when the use case runs, then it does not ask the outbox to deliver",
    async (_name, answer) => {
      const { dispatch, deliverLimits } = setup(answer);

      await dispatch.takeBackJob(OLIVE, { ...toUnassigned, techId: DAN });

      expect(deliverLimits).toEqual([]);
    },
  );

  it("given a take-back answered with the tech not notified, when the use case runs, then it does not ask the outbox to deliver", async () => {
    const { dispatch, deliverLimits } = setup({
      outcome: "taken_back",
      job: jobRow("new", null),
      tech_notified: false,
      new_tech_notified: false,
    });

    const result = await dispatch.takeBackJob(OLIVE, toUnassigned);

    expect(result).toMatchObject({ ok: true, value: { techNotified: false } });
    expect(deliverLimits).toEqual([]);
  });

  it("given a take-back where only the new tech was told, when the use case runs, then it asks the outbox to deliver once", async () => {
    const { dispatch, deliverLimits } = setup({
      outcome: "taken_back",
      job: jobRow("accepted", DAN),
      tech_notified: false,
      new_tech_notified: true,
    });

    const result = await dispatch.takeBackJob(OLIVE, { ...toUnassigned, techId: DAN });

    expect(result).toMatchObject({
      ok: true,
      value: { techNotified: false, newTechNotified: true },
    });
    expect(deliverLimits).toHaveLength(1);
  });
});
