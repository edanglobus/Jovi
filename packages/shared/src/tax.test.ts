// B718 acceptance: agent-os/specs/2026-12-26-0900-tax-on-top/acceptance.md (Money rules)
import { describe, expect, it } from "vitest";
import type { Cents } from "./money";
import { paidCents, taxOf, taxRateOfText, taxRateText } from "./tax";

const tax = (amount: number, basisPoints: number | null | undefined) =>
  taxOf(amount as Cents, basisPoints);

describe("taxOf", () => {
  it("Given $100 and 825, then the tax is $8.25; half a cent rounds up; no rate is no tax", () => {
    expect(tax(10_000, 825)).toBe(825);
    expect([tax(50, 100), tax(49, 100)]).toEqual([1, 0]);
    expect([tax(10_000, null), tax(10_000, undefined), tax(10_000, 0)]).toEqual([0, 0, 0]);
  });
  it("Given the largest amount at 100%, then the tax is still exact", () => {
    expect(tax(9_999_999, 10_000)).toBe(9_999_999);
  });
});

describe("a typed rate", () => {
  it("Given text, then it is the rate in basis points; blank is none, and anything else is not a rate", () => {
    expect(["8.25%", " 8 ", "0", "", " % ", "101", "8.255", "abc"].map(taxRateOfText)).toEqual([
      825,
      800,
      0,
      null,
      null,
      undefined,
      undefined,
      undefined,
    ]);
    expect([825, 0, null, undefined].map(taxRateText)).toEqual(["8.25%", "0%", "", ""]);
  });
});

// B738 acceptance: agent-os/specs/2026-12-26-0900-tax-on-top/b738.md
describe("paidCents", () => {
  it("W6. Given an amount and a tax, then `paidCents` adds them; tax 0, null or left out is the amount; no amount is null", () => {
    const paid = (amountCents: number | null, taxCents?: number | null) =>
      paidCents({ amountCents, taxCents });

    const sums = [paid(10_000, 800), paid(10_000, 0), paid(10_000, null), paid(10_000)];
    const none = [paid(null, 800), paid(null)];

    expect(sums).toEqual([10_800, 10_000, 10_000, 10_000]);
    expect(none).toEqual([null, null]);
  });
});
