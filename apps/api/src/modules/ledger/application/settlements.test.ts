// Spec: agent-os/specs/2026-12-26-0840-week-closed-notice (B646, acceptance "API"): outbox delivery after
// Close week. Through the module's door, with a fake database that answers like ledger.close_settlement
// and the Idempotency-Key claim.
import { describe, expect, it } from "vitest";
import { createFakeDb } from "../../../platform/db";
import { createLedgerModule } from "../index";

const OLIVE = "0193b6a0-7c00-7000-8000-0000000000a0";
const ANN = "0193b6a0-7c00-7000-8000-0000000000a1";
const BUSINESS = "0193b6a0-7c00-7000-8000-00000000000a";
const SETTLEMENT = "0193b6a0-7c00-7000-8000-000000000101";

/** The settlement as ledger.close_settlement answers it. */
const row = {
  id: SETTLEMENT,
  business_id: BUSINESS,
  tech_id: ANN,
  amount_cents: -8900,
  entry_count: 3,
  closed_at: "2026-12-26T22:00:00.123456+00:00",
  closed_by: OLIVE,
};
/** The same one as a saved Idempotency-Key answer (the API's shape). */
const saved = {
  settlement: {
    id: SETTLEMENT,
    businessId: BUSINESS,
    techId: ANN,
    amountCents: -8900,
    entryCount: 3,
    closedAt: "2026-12-26T22:00:00.123Z",
    closedBy: OLIVE,
  },
};

/** Closes a week over a database with this key claim and answer; says how often the outbox was asked. */
async function close(answer: unknown, claim: unknown = { outcome: "new" }) {
  const db = createFakeDb((text) => {
    if (text.includes("claim_idempotency_key")) return [{ claim }];
    if (text.includes("ledger.close_settlement")) return [{ answer }];
    return [{}];
  });
  const limits: (number | undefined)[] = [];
  const outbox = {
    deliverDue: async (limit?: number) => {
      limits.push(limit);
    },
  };
  const result = await createLedgerModule({ db, outbox }).closeSettlement(
    OLIVE,
    { businessId: BUSINESS, techId: ANN, seenBalanceCents: -8900 },
    { key: "0193b6a0-7c00-7000-8000-0000000000f9", requestHash: "hash" },
  );
  return { result, limits };
}

describe("closeSettlement", () => {
  it("Given a close answered `closed`, when the use case runs, then the outbox is asked to deliver once", async () => {
    const { result, limits } = await close({ outcome: "closed", settlement: row });

    expect(result).toEqual({ ok: true, value: saved });
    expect(limits).toEqual([expect.any(Number)]);
  });

  it("Given a repeated `Idempotency-Key`, when the use case runs, then it answers the saved settlement and asks for no delivery", async () => {
    const { result, limits } = await close(undefined, { outcome: "repeat", answer: saved });

    expect(result).toEqual({ ok: true, value: saved });
    expect(limits).toEqual([]);
  });

  it.each(["nothing_to_settle", "balance_changed"])(
    "Given a close refused as `%s`, when the use case runs, then it asks for no delivery",
    async (outcome) => {
      const { result, limits } = await close({ outcome });

      expect(result).toEqual({ ok: false, error: outcome });
      expect(limits).toEqual([]);
    },
  );

  it("Given a key used for another request, when the use case runs, then it asks for no delivery", async () => {
    const { result, limits } = await close(undefined, { outcome: "reused" });

    expect(result).toEqual({ ok: false, error: "idempotency_key_reused" });
    expect(limits).toEqual([]);
  });
});
