// B795 acceptance: agent-os/specs/2026-12-26-2030-told-and-closed-price/acceptance.md (Shared)
import { describe, expect, it } from "vitest";
import { toldAndClosed } from "./told-price";

describe("toldAndClosed", () => {
  it('Given a told price and another closing price, then both are text, without ".00" on whole dollars', () => {
    expect(toldAndClosed(15_000, 22_000)).toEqual({ told: "$150", closed: "$220" });
    expect(toldAndClosed(15_050, 14_000)).toEqual({ told: "$150.50", closed: "$140" });
  });

  it("Given no told price, no closing price or two equal ones, then null; $0 told is a price", () => {
    expect(toldAndClosed(null, 22_000)).toBeNull();
    expect(toldAndClosed(undefined, 22_000)).toBeNull();
    expect(toldAndClosed(15_000, null)).toBeNull();
    expect(toldAndClosed(15_000, 15_000)).toBeNull();
    expect(toldAndClosed(0, 5_000)).toEqual({ told: "$0", closed: "$50" });
  });
});
