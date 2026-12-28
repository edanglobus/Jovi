import { describe, expect, it } from "vitest";
import { dollars, roundDollars } from "./own-pay";

describe("whole dollars", () => {
  it("given a loss of $19.50, when it is rounded, then it says -$20 like the web", () => {
    expect(roundDollars(-1950)).toBe(-20);
    expect(dollars(-1950)).toBe("-$20");
    expect(dollars(1950)).toBe("$20");
  });

  it("given a few cents lost, when it is rounded, then it is $0, never -$0", () => {
    expect(Object.is(roundDollars(-40), 0)).toBe(true);
  });
});
