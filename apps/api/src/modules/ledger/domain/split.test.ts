import type { Cents } from "@jovi/shared";
import { describe, expect, it } from "vitest";
import {
  balanceChange,
  type JobSplit,
  type Party,
  pickSplitPercent,
  type SplitInput,
  splitJob,
  splitPartLines,
} from "./split";

const c = (value: number) => value as Cents;

function splitOk(input: SplitInput): JobSplit {
  const result = splitJob(input);
  if (!result.ok) throw new Error(`expected a split, got ${result.error}`);
  return result.value;
}

const example: SplitInput = {
  amount: c(20000),
  partsCents: c(4000),
  partsPaidBy: "tech",
  techPercent: 35,
};

// Parts cost more than the job: a $10 loss shared by percent (issue #6).
const lossExample: SplitInput = { ...example, amount: c(4000), partsCents: c(5000) };

describe("splitJob", () => {
  it("given a $200 job with $40 parts paid by the tech and a 35% tech percent, when it is split, then the tech gets $96 and the business gets $104", () => {
    const split = splitOk(example);

    expect(split).toEqual({ techShare: 9600, businessShare: 10400 });
  });

  it("given a $200 job with $40 parts paid by the business and a 35% tech percent, when it is split, then the tech gets $56 and the business gets $144", () => {
    const split = splitOk({ ...example, partsPaidBy: "business" });

    expect(split).toEqual({ techShare: 5600, businessShare: 14400 });
  });

  it("given a $200 job with no parts and a 35% tech percent, when it is split, then the tech gets $70 and the business gets $130", () => {
    const split = splitOk({ ...example, partsCents: c(0) });

    expect(split).toEqual({ techShare: 7000, businessShare: 13000 });
  });

  it("given a split that leaves a single cent, when it is split, then the leftover cent goes to the business", () => {
    // 35% of $10.01 is 350.35 cents: the tech gets 350, the business 651.
    const split = splitOk({ ...example, amount: c(1001), partsCents: c(0) });

    expect(split).toEqual({ techShare: 350, businessShare: 651 });
  });

  it("given any whole-cent amount, parts and percent, when it is split, then the two shares add up to the job amount", () => {
    for (const amount of [1, 7, 999, 1001, 12345, 20000, 987654]) {
      for (const partsCents of [0, 1, Math.floor(amount / 3), amount]) {
        for (const techPercent of [0, 1, 33, 35, 50, 99, 100]) {
          for (const partsPaidBy of ["tech", "business"] as const) {
            const split = splitOk({
              amount: c(amount),
              partsCents: c(partsCents),
              partsPaidBy,
              techPercent,
            });

            expect(split.techShare + split.businessShare).toBe(amount);
          }
        }
      }
    }
  });

  it("given a $0 job, when it is split, then both shares are $0", () => {
    const split = splitOk({ ...example, amount: c(0), partsCents: c(0) });

    expect(split).toEqual({ techShare: 0, businessShare: 0 });
  });

  it("given an amount or parts cost that is not whole cents, when it is split, then it fails with amount_not_cents", () => {
    expect(splitJob({ ...example, amount: c(100.5) })).toEqual({
      ok: false,
      error: "amount_not_cents",
    });
    expect(splitJob({ ...example, partsCents: c(0.5) })).toEqual({
      ok: false,
      error: "amount_not_cents",
    });
  });

  it("given a negative amount or parts cost, when it is split, then it fails with amount_negative", () => {
    expect(splitJob({ ...example, amount: c(-100) })).toEqual({
      ok: false,
      error: "amount_negative",
    });
    expect(splitJob({ ...example, partsCents: c(-1) })).toEqual({
      ok: false,
      error: "amount_negative",
    });
  });

  it("given a $40 job with $50 parts paid by the tech and a 35% tech percent, when it is split, then the tech gets $46.50 and the business gets -$6.50", () => {
    const split = splitOk(lossExample);

    expect(split).toEqual({ techShare: 4650, businessShare: -650 });
  });

  it("given a $40 job with $50 parts paid by the business and a 35% tech percent, when it is split, then the tech gets -$3.50 and the business gets $43.50", () => {
    const split = splitOk({ ...lossExample, partsPaidBy: "business" });

    expect(split).toEqual({ techShare: -350, businessShare: 4350 });
  });

  it("given a loss whose tech part is not whole cents, when it is split, then the tech part rounds toward zero and the leftover cent of loss goes to the business", () => {
    // A $10.01 loss at 35% is 350.35 cents: the tech carries 350, the business 651.
    const split = splitOk({ ...lossExample, amount: c(0), partsCents: c(1001) });

    expect(split).toEqual({ techShare: 651, businessShare: -651 });
  });

  it("given any whole-cent amount and parts above it, when it is split, then the two shares add up to the job amount", () => {
    const cases = [0, 1, 7, 999, 1001, 20000].flatMap((amount) =>
      [amount + 1, amount + 99, amount * 3 + 7, 987654].flatMap((partsCents) =>
        [0, 1, 33, 35, 50, 99, 100].flatMap((techPercent) =>
          (["tech", "business"] as const).map((partsPaidBy) => ({
            amount: c(amount),
            partsCents: c(partsCents),
            partsPaidBy,
            techPercent,
          })),
        ),
      ),
    );

    for (const input of cases) {
      const split = splitOk(input);
      const loss = input.partsCents - input.amount;
      const techLoss = (input.partsPaidBy === "tech" ? input.partsCents : 0) - split.techShare;

      expect(split.techShare + split.businessShare).toBe(input.amount);
      expect(techLoss).toBe(Math.floor((loss * input.techPercent) / 100));
    }
  });

  it("given parts above the job amount and the largest safe parts cost, when it is split, then the shares are exact and add up to the job amount", () => {
    const partsCents = Number.MAX_SAFE_INTEGER;

    const split = splitOk({ ...lossExample, amount: c(0), partsCents: c(partsCents) });

    const techLoss = (BigInt(partsCents) * 35n) / 100n;
    expect(BigInt(split.techShare)).toBe(BigInt(partsCents) - techLoss);
    expect(split.techShare + split.businessShare).toBe(0);
  });

  it("given a tech percent below 0, above 100 or not whole, when it is split, then it fails with percent_invalid", () => {
    for (const techPercent of [-1, 101, 35.5, Number.NaN]) {
      expect(splitJob({ ...example, techPercent })).toEqual({
        ok: false,
        error: "percent_invalid",
      });
    }
  });
  it("given the largest safe amount, when it is split, then the shares are exact and add up to the job amount", () => {
    const amount = Number.MAX_SAFE_INTEGER;

    const split = splitOk({
      amount: c(amount),
      partsCents: c(0),
      partsPaidBy: "tech",
      techPercent: 35,
    });

    expect(BigInt(split.techShare)).toBe((BigInt(amount) * 35n) / 100n);
    expect(split.techShare + split.businessShare).toBe(amount);
  });
});

describe("pickSplitPercent", () => {
  it("given a job percent, a tech percent and a business default, when the percent is picked, then the job percent wins", () => {
    expect(pickSplitPercent({ job: 50, tech: 40, business: 35 })).toBe(50);
  });

  it("given a tech percent and a business default but no job percent, when the percent is picked, then the tech percent wins", () => {
    expect(pickSplitPercent({ tech: 40, business: 35 })).toBe(40);
  });

  it("given only a business default, when the percent is picked, then the business default is used", () => {
    expect(pickSplitPercent({ business: 35 })).toBe(35);
  });

  it("given a 0% job percent, a tech percent and a business default, when the percent is picked, then 0% is used", () => {
    expect(pickSplitPercent({ job: 0, tech: 40, business: 35 })).toBe(0);
  });
});

describe("balanceChange", () => {
  it("given the $200 / $40 tech parts / 35% split and the tech collected cash, when the balance change is computed, then the tech owes the business $104", () => {
    const change = balanceChange(splitOk(example), "tech");

    expect(change).toBe(-10400);
  });

  it("given the same split and the business collected by card, when the balance change is computed, then the business owes the tech $96", () => {
    const change = balanceChange(splitOk(example), "business");

    expect(change).toBe(9600);
  });

  it("given the $40 / $50 tech parts / 35% split and the tech collected cash, when the balance change is computed, then the business owes the tech $6.50", () => {
    const change = balanceChange(splitOk(lossExample), "tech");

    expect(change).toBe(650);
  });

  it("given the same loss split and the business collected by card, when the balance change is computed, then the business owes the tech $46.50", () => {
    const change = balanceChange(splitOk(lossExample), "business");

    expect(change).toBe(4650);
  });
});

describe("splitPartLines", () => {
  const lines = (...parts: [number, Party][]) =>
    parts.map(([costCents, paidBy]) => ({ costCents: c(costCents), paidBy }));

  it("given part lines paid by the tech and by the business, when the job is split, then each payer gets their parts back and the rest is split by the percent", () => {
    const result = splitPartLines({
      amount: c(20000),
      parts: lines([3000, "tech"], [1000, "business"]),
      techPercent: 35,
    });

    // Rest $160 at 35% = $56 to the tech, plus the tech's $30 parts.
    expect(result).toEqual({ ok: true, value: { techShare: 8600, businessShare: 11400 } });
  });

  it.each([
    ["tech", 20000, 4000],
    ["business", 20000, 4000],
    ["tech", 4000, 5000],
    ["business", 4001, 5000],
  ] as const)(
    "given every part paid by the %s (amount %i, parts %i), when the job is split, then the shares match splitJob",
    (payer, amount, parts) => {
      const single = splitOk({
        amount: c(amount),
        partsCents: c(parts),
        partsPaidBy: payer,
        techPercent: 35,
      });

      expect(
        splitPartLines({
          amount: c(amount),
          parts: lines([parts - 1000, payer], [1000, payer]),
          techPercent: 35,
        }),
      ).toEqual({ ok: true, value: single });
    },
  );

  it("given no part lines, when the job is split, then the whole amount is split by the percent", () => {
    expect(splitPartLines({ amount: c(10001), parts: [], techPercent: 35 })).toEqual({
      ok: true,
      value: { techShare: 3500, businessShare: 6501 },
    });
  });

  it("given a part line that is not whole cents, when the job is split, then it is refused", () => {
    expect(
      splitPartLines({ amount: c(100), parts: lines([1.5, "tech"]), techPercent: 35 }),
    ).toEqual({ ok: false, error: "amount_not_cents" });
  });
});

describe("the F4 close example", () => {
  it("given the $200 job, $40 parts paid by the tech, 35% and cash to the tech, when it is closed, then the shares are $96 and $104 and the tech's move is -$104; paid to the business it is +$96", () => {
    const split = splitOk(example);

    expect(split).toEqual({ techShare: 9600, businessShare: 10400 });
    expect(balanceChange(split, "tech")).toBe(-10400);
    expect(balanceChange(split, "business")).toBe(9600);
  });
});

// Spec: agent-os/specs/2026-12-20-1830-job-type-percent (B298, Edan #485): job, then job type,
// then tech, then business default.
describe("pickSplitPercent with a job type percent", () => {
  it("Given job 50%, job type 40%, tech 30% and default 35%, when the percent is picked, then it is 50", () => {
    const percent = pickSplitPercent({ job: 50, jobType: 40, tech: 30, business: 35 });

    expect(percent).toBe(50);
  });

  it("Given no job percent, job type 40% and tech 30%, when the percent is picked, then it is 40", () => {
    const percent = pickSplitPercent({ jobType: 40, tech: 30, business: 35 });

    expect(percent).toBe(40);
  });

  it("Given no job percent, no job type percent and tech 30%, when the percent is picked, then it is 30", () => {
    const percent = pickSplitPercent({ tech: 30, business: 35 });

    expect(percent).toBe(30);
  });

  it("Given no job, job type or tech percent, when the percent is picked, then it is the business default", () => {
    const percent = pickSplitPercent({ business: 35 });

    expect(percent).toBe(35);
  });

  it("Given job type 0% and tech 30%, when the percent is picked, then it is 0 (0 is a percent, only null falls through)", () => {
    const percent = pickSplitPercent({ jobType: 0, tech: 30, business: 35 });

    expect(percent).toBe(0);
  });
});
