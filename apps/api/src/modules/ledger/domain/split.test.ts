import { type Cents, type JobSplit, type Party, type SplitInput, splitJob } from "@jovi/shared";
import { describe, expect, it } from "vitest";
import {
  balanceChange,
  percentOf,
  pickSplitPercent,
  splitClose,
  splitPartLines,
  splitQuote,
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

// The splitJob cases moved with it to packages/shared/src/split.test.ts (B474).
describe("the ledger's door", () => {
  it("Given `splitJob` lives in `@jovi/shared`, when the ledger's door exports it, then it is the same function, not a copy", async () => {
    const door = await import("..");

    expect(splitJob).toBeTypeOf("function");
    expect(door.splitJob).toBe(splitJob);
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
    const change = balanceChange(splitOk(example), "tech", 0);

    expect(change).toBe(-10400);
  });

  it("given the same split and the business collected by card, when the balance change is computed, then the business owes the tech $96", () => {
    const change = balanceChange(splitOk(example), "business", 0);

    expect(change).toBe(9600);
  });

  it("given the $40 / $50 tech parts / 35% split and the tech collected cash, when the balance change is computed, then the business owes the tech $6.50", () => {
    const change = balanceChange(splitOk(lossExample), "tech", 0);

    expect(change).toBe(650);
  });

  it("given the same loss split and the business collected by card, when the balance change is computed, then the business owes the tech $46.50", () => {
    const change = balanceChange(splitOk(lossExample), "business", 0);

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
    expect(balanceChange(split, "tech", 0)).toBe(-10400);
    expect(balanceChange(split, "business", 0)).toBe(9600);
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

// Spec: agent-os/specs/2026-12-25-2300-owner-no-split (B641)
describe("splitClose when the tech is an owner", () => {
  const set = {
    jobPercent: 50,
    jobTypePercent: 40,
    techPercent: 30,
    businessPercent: 35,
    techSharesTax: false,
  };
  const cash = {
    amountCents: 20000,
    parts: [{ name: "Cylinder", quantity: 1, costCents: 4000, paidBy: "tech" as const }],
    paymentMethod: "cash" as const,
    paidTo: "tech" as const,
  };

  it("Given an owner on a $200 job with cash and a $40 part they paid, whatever percents are set, then all $200 is the business's, the money and the part count as the business's, and the balance does not move", () => {
    const split = splitClose(cash, { ...set, techOwns: true });

    expect(split).toEqual({
      ok: true,
      value: {
        parts: [{ name: "Cylinder", quantity: 1, costCents: 4000, paidBy: "business" }],
        paidTo: "business",
        techPercent: 0,
        techShareCents: 0,
        businessShareCents: 20000,
        balanceChangeCents: 0,
        taxBasisPoints: null,
        taxCents: 0,
        techSharesTax: false,
      },
    });
  });

  it("Given a tech who is no owner, then the split is as before: $40 back plus half of $160, and they owe the rest", () => {
    const split = splitClose(cash, { ...set, techOwns: false });

    expect(split).toMatchObject({
      value: {
        paidTo: "tech",
        parts: cash.parts,
        techShareCents: 12000,
        balanceChangeCents: -8000,
      },
    });
  });
});

// Spec: agent-os/specs/2026-12-26-0900-tax-on-top (B718): the table in shape.md
describe("splitClose with tax", () => {
  const view = {
    jobPercent: null,
    jobTypePercent: null,
    techPercent: 40,
    businessPercent: 35,
    techOwns: false,
    techSharesTax: false,
  };
  const close = (
    change: Partial<Parameters<typeof splitClose>[0]>,
    viewChange: Partial<typeof view> = {},
  ) => {
    const split = splitClose(
      { amountCents: 10000, parts: [], paymentMethod: "cash", taxBasisPoints: 800, ...change },
      { ...view, ...viewChange },
    );
    if (!split.ok) throw new Error(split.error);
    const { techShareCents, businessShareCents, balanceChangeCents, taxCents } = split.value;
    return [techShareCents, businessShareCents, taxCents, balanceChangeCents];
  };

  it("Given a business that keeps the tax, then the shares are the same as without tax, and a tech who took the cash owes the business's share and the tax; by card the business owes the tech's share", () => {
    expect(close({ taxBasisPoints: null })).toEqual([4000, 6000, 0, -6000]);
    expect(close({})).toEqual([4000, 6000, 800, -6800]);
    expect(close({ paymentMethod: "card" })).toEqual([4000, 6000, 800, 4000]);
  });

  it("Given a business that splits it, then the tech's share is their percent of amount + tax, and the shares still add up to the amount", () => {
    expect(close({}, { techSharesTax: true })).toEqual([4320, 5680, 800, -6480]);
    expect(close({ paymentMethod: "card" }, { techSharesTax: true })).toEqual([
      4320, 5680, 800, 4320,
    ]);
  });

  it("Given parts the tech paid and a split tax, then the parts go back before the percent, as without tax", () => {
    const parts = [{ name: "Lock", quantity: 1, costCents: 2000, paidBy: "tech" as const }];

    // 10000 + 800 - 2000 = 8800; 40% is 3520, and 2000 back.
    expect(close({ parts }, { techSharesTax: true })).toEqual([5520, 4480, 800, -5280]);
  });

  it("Given an owner who does the job, then there is no move, with tax too", () => {
    expect(close({}, { techOwns: true })).toEqual([0, 10000, 800, 0]);
    expect(close({}, { techOwns: true, techSharesTax: true })).toEqual([0, 10000, 800, 0]);
  });

  it("Given a close that says nothing about tax, null or 0, then there is no tax", () => {
    for (const taxBasisPoints of [undefined, null, 0]) {
      expect(close({ taxBasisPoints })[2]).toBe(0);
    }
  });
});

// Spec: agent-os/specs/2026-12-28-1400-servlex-look (B897)
describe("splitQuote", () => {
  it("Given parts of both payers, a shared tax and an odd cent, when an open job is split, then the business keeps what the close would leave it", () => {
    const view = {
      jobPercent: null,
      jobTypePercent: 45,
      techPercent: 35,
      businessPercent: 40,
      techOwns: false,
      techSharesTax: true,
    };
    const part = { name: "Lock", quantity: 1 };

    for (const amountCents of [20_001, 10_000, 3333, 0]) {
      for (const techOwns of [false, true]) {
        const closed = splitClose(
          {
            amountCents,
            parts: [
              { ...part, costCents: c(2501), paidBy: "business" },
              { ...part, costCents: c(999), paidBy: "tech" },
            ],
            paymentMethod: "cash",
            taxBasisPoints: 825,
          },
          { ...view, techOwns },
        );
        if (!closed.ok) throw new Error(closed.error);
        const byBusiness = closed.value.parts
          .filter((one) => one.paidBy === "business")
          .reduce((sum, one) => sum + one.costCents, 0);

        const open = splitQuote({
          priceCents: amountCents,
          partsCents: 3500,
          techPercent: percentOf({ ...view, techOwns }),
          taxBasisPoints: 825,
          techSharesTax: true,
        });

        expect(open.businessKeepsCents).toBe(closed.value.businessShareCents - byBusiness);
      }
    }
  });
});
