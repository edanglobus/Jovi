import { describe, expect, it } from "vitest";
import { centsSchema, formatCents, toCents } from "./money";

describe("money", () => {
  it("turns dollars into whole cents without float errors", () => {
    expect(toCents(0.1 + 0.2)).toBe(30);
    expect(toCents(19.99)).toBe(1999);
  });

  it("formats cents as dollars", () => {
    expect(formatCents(toCents(1234.5))).toBe("$1,234.50");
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
