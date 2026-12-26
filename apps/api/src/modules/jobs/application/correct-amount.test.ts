// Spec: agent-os/specs/2026-12-14-0600-ledger-balance
import type { Cents, Job, JobClose } from "@jovi/shared";
import { describe, expect, it } from "vitest";
import { correctJobAmount } from "./correct-amount";
import type {
  CorrectMoney,
  CorrectOutcome,
  CorrectRefusal,
  CorrectView,
  JobCorrectRepo,
} from "./ports";

const OLIVE = "0193b6a0-7c00-7000-8000-0000000000a0";
const BUSINESS = "0193b6a0-7c00-7000-8000-00000000000a";
const JOB = "0193b6a0-7c00-7000-8000-0000000000c1";
const once = { key: "0193b6a0-7c00-7000-8000-0000000000f9", requestHash: "a".repeat(64) };

const answer = {
  job: { id: JOB } as Job,
  close: { result: "done" } as JobClose,
  correctionCents: 1 as Cents,
};

function fakeRepo(view: CorrectView, outcome: CorrectOutcome = { outcome: "corrected", answer }) {
  const writes: (CorrectMoney | CorrectRefusal)[] = [];
  const corrections: JobCorrectRepo = {
    correct: async (_userId, _request, decide) => {
      if (outcome.outcome === "corrected") writes.push(decide(view));
      return outcome;
    },
  };
  return { corrections, writes };
}

/** Closed with no tax, in a business that keeps it (B718). */
const noTax = { taxBasisPoints: null, techSharesTax: false };

const input = (amountCents: number) => ({
  businessId: BUSINESS,
  jobId: JOB,
  amountCents,
  reason: "Customer paid for a second lock",
});

describe("correctJobAmount", () => {
  it("given a done job of $200 with $40 parts of the tech at 35% paid to the tech, when the owner corrects it to $300, then the split is made again from the saved percent, parts and payer", async () => {
    const { corrections, writes } = fakeRepo({
      techPercent: 35,
      paidTo: "tech",
      ...noTax,
      parts: [{ costCents: 4000 as Cents, paidBy: "tech" }],
    });
    const result = await correctJobAmount({ corrections })(OLIVE, input(30000), once);

    expect(result).toEqual({ ok: true, value: answer });
    // 30000 - 4000 = 26000; tech 35% = 9100 + 4000 parts back.
    expect(writes).toEqual([
      {
        amountCents: 30000,
        taxBasisPoints: null,
        taxCents: 0,
        techShareCents: 13100,
        businessShareCents: 16900,
        balanceChangeCents: -16900,
      },
    ]);
  });

  it("given a card job paid to the business, when it is corrected, then the move is the tech's share", async () => {
    const { corrections, writes } = fakeRepo({
      techPercent: 30,
      paidTo: "business",
      ...noTax,
      parts: [],
    });
    await correctJobAmount({ corrections })(OLIVE, input(20000), once);

    expect(writes[0]).toMatchObject({ techShareCents: 6000, balanceChangeCents: 6000 });
  });

  it.each([
    ["not_found", "not_found"],
    ["illegal", "illegal_status_change"],
    ["reused", "idempotency_key_reused"],
  ] as const)(
    "given the repo answers %s, when corrected, then the error is %s",
    async (outcome, error) => {
      const { corrections } = fakeRepo(
        { techPercent: 30, paidTo: "tech", ...noTax, parts: [] },
        { outcome },
      );
      expect(await correctJobAmount({ corrections })(OLIVE, input(100), once)).toEqual({
        ok: false,
        error,
      });
    },
  );
});

// Spec: agent-os/specs/2026-12-18-2310-correction-parts-confirm (B78)
describe("correctJobAmount below the parts cost", () => {
  /** Like the real repo: runs `decide`; a refusal (no money) rolls back and nothing is written. */
  function deciding(view: CorrectView) {
    const writes: CorrectMoney[] = [];
    const corrections: JobCorrectRepo = {
      correct: async (_userId, _request, decide) => {
        const decided: unknown = decide(view);
        if (typeof decided !== "object" || decided === null || !("amountCents" in decided)) {
          return { outcome: "parts_above_amount_not_confirmed" };
        }
        writes.push(decided as CorrectMoney);
        return { outcome: "corrected", answer };
      },
    };
    return { corrections, writes };
  }

  const techParts = (costCents: number): CorrectView => ({
    techPercent: 35,
    paidTo: "tech",
    ...noTax,
    parts: [{ costCents: costCents as Cents, paidBy: "tech" }],
  });
  const confirmed = (amountCents: number) => ({
    ...input(amountCents),
    confirmPartsAboveAmount: true,
  });

  it("Given a done job whose parts cost more than the new amount and no confirm, when the owner corrects the amount, then it is refused with `parts_above_amount_not_confirmed` and nothing is written", async () => {
    const { corrections, writes } = deciding(techParts(4000));

    const result = await correctJobAmount({ corrections })(OLIVE, input(3000), once);

    expect(result).toEqual({ ok: false, error: "parts_above_amount_not_confirmed" });
    expect(writes).toEqual([]);
  });

  it("Given a done job whose parts cost more than the new amount and `confirmPartsAboveAmount: true`, when the owner corrects the amount, then it is saved, the loss is shared by percent and a correction entry is written", async () => {
    const { corrections, writes } = deciding(techParts(4000));

    const result = await correctJobAmount({ corrections })(OLIVE, confirmed(3000), once);

    expect(result).toEqual({ ok: true, value: answer });
    // 3000 - 4000 = -1000; tech 35% = -350 + 4000 parts back.
    expect(writes).toEqual([
      expect.objectContaining({
        amountCents: 3000,
        techShareCents: 3650,
        businessShareCents: -650,
      }),
    ]);
  });

  it("Given parts that cost exactly the new amount, when the owner corrects without a confirm, then it is saved", async () => {
    const { corrections, writes } = deciding(techParts(4000));

    const result = await correctJobAmount({ corrections })(OLIVE, input(4000), once);

    expect(result.ok).toBe(true);
    expect(writes).toHaveLength(1);
  });

  it("Given parts that cost less than the new amount, when the owner corrects without a confirm, then it is saved as before", async () => {
    const { corrections, writes } = deciding(techParts(4000));

    const result = await correctJobAmount({ corrections })(OLIVE, input(30000), once);

    expect(result.ok).toBe(true);
    expect(writes).toEqual([
      expect.objectContaining({ amountCents: 30000, techShareCents: 13100 }),
    ]);
  });

  it("Given a done job with no parts, when the owner corrects to 0 without a confirm, then it is saved", async () => {
    const { corrections, writes } = deciding({
      techPercent: 30,
      paidTo: "business",
      ...noTax,
      parts: [],
    });

    const result = await correctJobAmount({ corrections })(OLIVE, input(0), once);

    expect(result.ok).toBe(true);
    expect(writes).toEqual([expect.objectContaining({ amountCents: 0, techShareCents: 0 })]);
  });

  it("Given parts from both the tech and the business, when they are added up, then every line counts, whoever paid", async () => {
    // Each line alone is below $30; together $40 is above.
    const { corrections, writes } = deciding({
      techPercent: 35,
      paidTo: "tech",
      ...noTax,
      parts: [
        { costCents: 2000 as Cents, paidBy: "tech" },
        { costCents: 2000 as Cents, paidBy: "business" },
      ],
    });

    const result = await correctJobAmount({ corrections })(OLIVE, input(3000), once);

    expect(result).toEqual({ ok: false, error: "parts_above_amount_not_confirmed" });
    expect(writes).toEqual([]);
  });

  it("given the repo answers parts_above_amount_not_confirmed, when corrected, then the error is parts_above_amount_not_confirmed", async () => {
    const { corrections } = fakeRepo(techParts(0), {
      outcome: "parts_above_amount_not_confirmed",
    });

    const result = await correctJobAmount({ corrections })(OLIVE, input(100), once);

    expect(result).toEqual({ ok: false, error: "parts_above_amount_not_confirmed" });
  });
});

// Spec: agent-os/specs/2026-12-26-0900-tax-on-top (B718)
describe("correctJobAmount with tax", () => {
  const taxed = (techSharesTax: boolean): CorrectView => ({
    techPercent: 40,
    paidTo: "tech",
    parts: [],
    taxBasisPoints: 800,
    techSharesTax,
  });
  const write = async (view: CorrectView, change: { taxBasisPoints?: number | null }) => {
    const { corrections, writes } = fakeRepo(view);
    await correctJobAmount({ corrections })(OLIVE, { ...input(20000), ...change }, once);
    return writes[0];
  };

  it("Given a correction of the amount, then the tax follows the rate it closed with; given another rate, then that one; null is no tax", async () => {
    expect(await write(taxed(false), {})).toMatchObject({
      taxBasisPoints: 800,
      taxCents: 1600,
      techShareCents: 8000,
      balanceChangeCents: -13600,
    });
    expect(await write(taxed(false), { taxBasisPoints: 1000 })).toMatchObject({
      taxCents: 2000,
      balanceChangeCents: -14000,
    });
    expect(await write(taxed(false), { taxBasisPoints: null })).toMatchObject({
      taxBasisPoints: null,
      taxCents: 0,
      balanceChangeCents: -12000,
    });
  });

  it("Given a job closed while the business split the tax, then a correction splits it too", async () => {
    expect(await write(taxed(true), {})).toMatchObject({
      techShareCents: 8640,
      businessShareCents: 11360,
      balanceChangeCents: -12960,
    });
  });
});
