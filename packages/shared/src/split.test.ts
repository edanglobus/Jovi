// The split rule both the API and the screens use (B474). The splitJob cases moved here from the
// API's ledger module word for word. Spec: agent-os/specs/2026-12-23-0013-web-settings-business
import { describe, expect, it } from "vitest";
import { type Cents, exampleSplit, type JobSplit, type SplitInput, splitJob } from ".";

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

// $300 job, $40 in parts paid by the business: $260 is left to share.
describe("exampleSplit", () => {
  it.each([
    { percent: 35, techShare: 9100, businessKeeps: 16900 },
    { percent: 45, techShare: 11700, businessKeeps: 14300 },
    { percent: 0, techShare: 0, businessKeeps: 26000 },
    { percent: 100, techShare: 26000, businessKeeps: 0 },
    { percent: 33, techShare: 8580, businessKeeps: 17420 },
  ])(
    "Given `exampleSplit` at $percent percent, then the tech gets $techShare cents and the business keeps $businessKeeps cents after its parts",
    ({ percent, techShare, businessKeeps }) => {
      const example = exampleSplit(percent);

      expect(example).toEqual({ techShare, businessKeeps });
    },
  );

  it("Given any whole percent, then the two example shares are whole cents and add up to $260", () => {
    for (let percent = 0; percent <= 100; percent += 1) {
      const { techShare, businessKeeps } = exampleSplit(percent);

      // 1% of $260 is exactly $2.60, so no percent leaves a part of a cent.
      expect(techShare).toBe(260 * percent);
      expect(Number.isInteger(businessKeeps)).toBe(true);
      expect(techShare + businessKeeps).toBe(26000);
    }
  });

  it("Given any whole percent, then the example is what `splitJob` answers, less the parts the business paid", () => {
    for (let percent = 0; percent <= 100; percent += 1) {
      const split = splitOk({
        amount: c(30000),
        partsCents: c(4000),
        partsPaidBy: "business",
        techPercent: percent,
      });

      const example = exampleSplit(percent);

      expect(example.techShare).toBe(split.techShare);
      expect(example.businessKeeps).toBe(split.businessShare - 4000);
    }
  });
});
