// Spec: agent-os/specs/2026-12-14-0600-ledger-balance
import type { Cents, Job, JobClose } from "@jovi/shared";
import { describe, expect, it } from "vitest";
import { correctJobAmount } from "./correct-amount";
import type { CorrectMoney, CorrectOutcome, CorrectView, JobCorrectRepo } from "./ports";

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
  const writes: CorrectMoney[] = [];
  const corrections: JobCorrectRepo = {
    correct: async (_userId, _request, decide) => {
      if (outcome.outcome === "corrected") writes.push(decide(view));
      return outcome;
    },
  };
  return { corrections, writes };
}

const input = (amountCents: number) => ({ businessId: BUSINESS, jobId: JOB, amountCents });

describe("correctJobAmount", () => {
  it("given a done job of $200 with $40 parts of the tech at 35% paid to the tech, when the owner corrects it to $300, then the split is made again from the saved percent, parts and payer", async () => {
    const { corrections, writes } = fakeRepo({
      techPercent: 35,
      paidTo: "tech",
      parts: [{ costCents: 4000 as Cents, paidBy: "tech" }],
    });
    const result = await correctJobAmount({ corrections })(OLIVE, input(30000), once);

    expect(result).toEqual({ ok: true, value: answer });
    // 30000 - 4000 = 26000; tech 35% = 9100 + 4000 parts back.
    expect(writes).toEqual([
      {
        amountCents: 30000,
        techShareCents: 13100,
        businessShareCents: 16900,
        balanceChangeCents: -16900,
      },
    ]);
  });

  it("given a card job paid to the business, when it is corrected, then the move is the tech's share", async () => {
    const { corrections, writes } = fakeRepo({ techPercent: 30, paidTo: "business", parts: [] });
    await correctJobAmount({ corrections })(OLIVE, input(20000), once);

    expect(writes[0]).toMatchObject({ techShareCents: 6000, balanceChangeCents: 6000 });
  });

  it.each([
    ["not_found", "not_found"],
    ["illegal", "illegal_status_change"],
    ["reused", "idempotency_key_reused"],
    ["settled", "job_settled"],
  ] as const)(
    "given the repo answers %s, when corrected, then the error is %s",
    async (outcome, error) => {
      const { corrections } = fakeRepo({ techPercent: 30, paidTo: "tech", parts: [] }, { outcome });
      expect(await correctJobAmount({ corrections })(OLIVE, input(100), once)).toEqual({
        ok: false,
        error,
      });
    },
  );
});
