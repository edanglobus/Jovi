import { describe, expect, it } from "vitest";
import { type Cents, centsSchema, formatMoney, toCents } from "./money";

describe("money", () => {
  it("turns dollars into whole cents without float errors", () => {
    expect(toCents(0.1 + 0.2)).toBe(30);
    expect(toCents(19.99)).toBe(1999);
  });

  it("formats cents as dollars", () => {
    expect(formatMoney(toCents(1234.5))).toBe("$1,234.50");
  });

  it("given cents, when formatMoney runs for en-US USD, then 1250 is $12.50 and -500 is -$5.00", () => {
    expect(formatMoney(1250 as Cents, "en-US", "USD")).toBe("$12.50");
    expect(formatMoney(-500 as Cents, "en-US", "USD")).toBe("-$5.00");
  });

  it('Given 18000 cents and trimZeroCents, when formatted, then it is "$180"; 18050 is "$180.50"; without the option 18000 stays "$180.00"', () => {
    const whole = formatMoney(18000 as Cents, "en-US", "USD", { trimZeroCents: true });
    const withCents = formatMoney(18050 as Cents, "en-US", "USD", { trimZeroCents: true });
    const plain = formatMoney(18000 as Cents);

    expect(whole).toBe("$180");
    expect(withCents).toBe("$180.50");
    expect(plain).toBe("$180.00");
  });

  it("rejects cents that are not whole numbers", () => {
    expect(centsSchema.safeParse(10.5).success).toBe(false);
  });
});

describe("centsSchema", () => {
  it("accepts whole cents", () => {
    expect(centsSchema.parse(1999)).toBe(1999);
  });
});
