import { describe, expect, it } from "vitest";
import { type Cents, centsOfText, centsSchema, formatMoney, toCents } from "./money";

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

describe("centsOfText", () => {
  it('Given commas as thousands groups ("1,250.00", "$1,250,000"), when centsOfText reads them, then they count; a comma anywhere else ("12,50", "1,25", "1250,000", "0,500", ",500") is not money', () => {
    const grouped = ["1,250.00", "1,250", "$1,250,000", "$12,500.5"];
    const wrong = [
      "12,50",
      "1,25",
      "1,2500",
      "1250,000",
      "0,500",
      ",500",
      "1,250,00",
      "1.250,00",
      "1,",
    ];

    const read = grouped.map((text) => centsOfText(text));
    const refused = wrong.map((text) => [text, centsOfText(text)]);

    expect(read).toEqual([125_000, 125_000, 125_000_000, 1_250_050]);
    expect(refused).toEqual(wrong.map((text) => [text, undefined]));
  });

  it('Given spaces around an amount, when centsOfText reads it, then they are ignored; a space inside ("12 50", "1 250") is not money', () => {
    const around = [" 45 ", "$ 45.50", "\t$45\n", "   "];
    const inside = ["12 50", "1 250", "45 .50", "1, 250"];

    const read = around.map((text) => centsOfText(text));
    const refused = inside.map((text) => [text, centsOfText(text)]);

    expect(read).toEqual([4500, 4550, 4500, null]);
    expect(refused).toEqual(inside.map((text) => [text, undefined]));
  });

  it("Given a dollar sign alone, twice or after the amount, or a minus, when centsOfText reads it, then it is not money", () => {
    const texts = ["$", "$$45", "45$", "-45"];

    const read = texts.map((text) => centsOfText(text));

    expect(read).toEqual([undefined, undefined, undefined, undefined]);
  });
});

describe("centsSchema", () => {
  it("accepts whole cents", () => {
    expect(centsSchema.parse(1999)).toBe(1999);
  });
});
