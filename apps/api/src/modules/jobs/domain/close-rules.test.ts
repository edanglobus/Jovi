import type { Cents } from "@jovi/shared";
import { describe, expect, it } from "vitest";
import { partsAboveAmount } from "./close-rules";

const line = (costCents: number, paidBy: "tech" | "business") => ({
  name: "Part",
  quantity: 1,
  costCents,
  paidBy,
});

describe("partsAboveAmount", () => {
  it("Given parts from both the tech and the business, when they are added up, then every line counts, whoever paid", () => {
    expect(partsAboveAmount(5000 as Cents, [line(3000, "tech"), line(2500, "business")])).toBe(
      true,
    );
    expect(partsAboveAmount(5500 as Cents, [line(3000, "tech"), line(2500, "business")])).toBe(
      false,
    );
  });

  it("Given parts that cost exactly the amount, when checked, then they are not above it", () => {
    expect(partsAboveAmount(4000 as Cents, [line(4000, "tech")])).toBe(false);
    expect(partsAboveAmount(0 as Cents, [])).toBe(false);
  });
});
