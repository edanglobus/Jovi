// Spec: agent-os/specs/2026-12-20-2130-web-price-range-row (B310): the "{min} to {max}" words,
// moved down so the job drawer and the new job form say a range the same way.
import { describe, expect, it } from "vitest";
import { priceRangeText } from ".";

describe("priceRangeText (B310)", () => {
  it("Given a range with cents (min 9550, max 18500), when the row shows, then it reads `$95.50 to $185`", () => {
    const withCents = priceRangeText(9550, 18500);
    const whole = priceRangeText(18000, 42000);
    const same = priceRangeText(18000, 18000);

    expect(withCents).toBe("$95.50 to $185");
    expect(whole).toBe("$180 to $420");
    expect(same).toBe("$180 to $180");
  });
});
