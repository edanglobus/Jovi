// Spec: agent-os/specs/2026-12-20-2130-web-price-range-row (B310): the open job's Price row is the
// quote, else the job type's range when both ends are set, else no row.
import { describe, expect, it } from "vitest";
import { priceText } from "./share";

const range = (priceMinCents: number | null, priceMaxCents: number | null) => ({
  priceMinCents,
  priceMaxCents,
});

describe("Price row words (B310)", () => {
  it("Given an open job quoted $180 whose job type is $180 to $420, when the Money card shows, then the Quote row reads `$180.00`", () => {
    const text = priceText(18000, range(18000, 42000));

    expect(text).toBe("$180.00");
  });

  it("Given an open job with no quote whose job type is $180 to $420, when the Money card shows, then the Price range row reads `$180 to $420`", () => {
    const text = priceText(null, range(18000, 42000));

    expect(text).toBe("$180 to $420");
  });

  it("Given a range with cents (min 9550, max 18500), when the row shows, then it reads `$95.50 to $185`", () => {
    const text = priceText(null, range(9550, 18500));

    expect(text).toBe("$95.50 to $185");
  });

  it("Given an open job with no quote whose job type has no range or only one end, when the Money card shows, then there is no Price row", () => {
    const texts = [
      priceText(null, range(null, null)),
      priceText(null, range(18000, null)),
      priceText(null, range(null, 42000)),
    ];

    expect(texts).toEqual([null, null, null]);
  });
});
