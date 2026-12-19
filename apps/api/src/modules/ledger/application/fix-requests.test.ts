// Spec: agent-os/specs/2026-12-15-2200-fix-request-notices (B197, acceptance "API": outbox
// delivery after an ask). Through the module's door, with a fake database that answers like
// ledger.ask_fix and the Idempotency-Key claim.
import { describe, expect, it } from "vitest";
import { createFakeDb } from "../../../platform/db";
import { createLedgerModule } from "../index";

const ANN = "0193b6a0-7c00-7000-8000-0000000000a1";
const BUSINESS = "0193b6a0-7c00-7000-8000-00000000000a";
const JOB = "0193b6a0-7c00-7000-8000-0000000000c1";
const ASK = "0193b6a0-7c00-7000-8000-000000000101";

/** The ask as ledger.ask_fix answers it. */
const askRow = {
  id: ASK,
  business_id: BUSINESS,
  job_id: JOB,
  job_number: 1042,
  job_type_name: "Car lockout",
  tech_id: ANN,
  tech_name: "Ann",
  reason: "wrong_price",
  note: null,
  created_at: "2026-12-15T22:00:00.123456+00:00",
  answered_at: null,
};

/** The same ask as a saved Idempotency-Key answer (the API's shape). */
const savedAnswer = {
  fixRequest: {
    id: ASK,
    businessId: BUSINESS,
    jobId: JOB,
    jobNumber: 1042,
    jobTypeName: "Car lockout",
    techId: ANN,
    techName: "Ann",
    reason: "wrong_price",
    note: null,
    createdAt: "2026-12-15T22:00:00.123Z",
    answeredAt: null,
  },
};

/** The ledger module over a database with this key claim and ask answer, and an outbox spy. */
function setup(answer: unknown, claim: unknown = { outcome: "new" }) {
  const db = createFakeDb((text) => {
    if (text.includes("claim_idempotency_key")) return [{ claim }];
    if (text.includes("ledger.ask_fix")) return [{ answer }];
    return [{}];
  });
  const deliverLimits: (number | undefined)[] = [];
  const outbox = {
    deliverDue: async (limit?: number) => {
      deliverLimits.push(limit);
    },
  };
  const ledger = createLedgerModule({ db, outbox });
  return { ledger, deliverLimits };
}

const input = {
  businessId: BUSINESS,
  jobId: JOB,
  reason: "wrong_price" as const,
  note: null,
};
const once = { key: "0193b6a0-7c00-7000-8000-0000000000f9", requestHash: "hash" };

describe("askFix", () => {
  it("Given an ask answered `asked`, when the use case runs, then it asks the outbox to deliver once", async () => {
    const { ledger, deliverLimits } = setup({ outcome: "asked", fix_request: askRow });

    const result = await ledger.askFix(ANN, input, once);

    expect(result).toMatchObject({ ok: true, value: { id: ASK, jobId: JOB } });
    expect(deliverLimits).toHaveLength(1);
    expect(deliverLimits[0]).toBeGreaterThan(0);
  });

  it.each([
    ["fix_already_asked", "fix_already_asked"],
    ["not_found", "not_found"],
    ["illegal", "illegal_status_change"],
  ])(
    "Given an ask answered `%s`, when the use case runs, then it does not ask the outbox to deliver",
    async (outcome, error) => {
      const { ledger, deliverLimits } = setup({ outcome });

      const result = await ledger.askFix(ANN, input, once);

      expect(result).toEqual({ ok: false, error });
      expect(deliverLimits).toEqual([]);
    },
  );

  it("Given a repeated `Idempotency-Key`, when the use case runs, then it answers the saved ask and does not ask the outbox to deliver", async () => {
    const { ledger, deliverLimits } = setup(undefined, { outcome: "repeat", answer: savedAnswer });

    const result = await ledger.askFix(ANN, input, once);

    expect(result).toEqual({ ok: true, value: savedAnswer.fixRequest });
    expect(deliverLimits).toEqual([]);
  });
});
