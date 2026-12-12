import type { Cents } from "@jovi/shared";
import { describe, expect, it } from "vitest";
import { balanceChange, type JobSplit, pickSplitPercent, type SplitInput, splitJob } from "./split";

const c = (value: number) => value as Cents;

function splitOk(input: SplitInput): JobSplit {
  const result = splitJob(input);
  if (!result.ok) throw new Error(`expected a split, got ${result.error}`);
  return result.value;
}

const example: SplitInput = {
  amount: c(20000),
  partsCost: c(4000),
  partsPaidBy: "tech",
  techPercent: 35,
};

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
    const split = splitOk({ ...example, partsCost: c(0) });

    expect(split).toEqual({ techShare: 7000, businessShare: 13000 });
  });

  it("given a split that leaves a single cent, when it is split, then the leftover cent goes to the business", () => {
    // 35% of $10.01 is 350.35 cents: the tech gets 350, the business 651.
    const split = splitOk({ ...example, amount: c(1001), partsCost: c(0) });

    expect(split).toEqual({ techShare: 350, businessShare: 651 });
  });

  it("given any whole-cent amount, parts and percent, when it is split, then the two shares add up to the job amount", () => {
    for (const amount of [1, 7, 999, 1001, 12345, 20000, 987654]) {
      for (const partsCost of [0, 1, Math.floor(amount / 3), amount]) {
        for (const techPercent of [0, 1, 33, 35, 50, 99, 100]) {
          for (const partsPaidBy of ["tech", "business"] as const) {
            const split = splitOk({
              amount: c(amount),
              partsCost: c(partsCost),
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
    const split = splitOk({ ...example, amount: c(0), partsCost: c(0) });

    expect(split).toEqual({ techShare: 0, businessShare: 0 });
  });

  it("given an amount or parts cost that is not whole cents, when it is split, then it fails with amount_not_cents", () => {
    expect(splitJob({ ...example, amount: c(100.5) })).toEqual({
      ok: false,
      error: "amount_not_cents",
    });
    expect(splitJob({ ...example, partsCost: c(0.5) })).toEqual({
      ok: false,
      error: "amount_not_cents",
    });
  });

  it("given a negative amount or parts cost, when it is split, then it fails with amount_negative", () => {
    expect(splitJob({ ...example, amount: c(-100) })).toEqual({
      ok: false,
      error: "amount_negative",
    });
    expect(splitJob({ ...example, partsCost: c(-1) })).toEqual({
      ok: false,
      error: "amount_negative",
    });
  });

  it("given parts cost above the job amount, when it is split, then it fails with parts_exceed_amount", () => {
    const result = splitJob({ ...example, amount: c(1000), partsCost: c(1001) });

    expect(result).toEqual({ ok: false, error: "parts_exceed_amount" });
  });

  it("given a tech percent below 0, above 100 or not whole, when it is split, then it fails with percent_invalid", () => {
    for (const techPercent of [-1, 101, 35.5, Number.NaN]) {
      expect(splitJob({ ...example, techPercent })).toEqual({
        ok: false,
        error: "percent_invalid",
      });
    }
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

  it("keeps a 0% job percent instead of falling back", () => {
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
});
