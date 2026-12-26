// B718 acceptance: agent-os/specs/2026-12-26-0900-tax-on-top/acceptance.md (Money rules)
import { describe, expect, it } from "vitest";
import type { Cents } from "./money";
import { taxOf } from "./tax";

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
