// Spec: agent-os/specs/2026-12-22-2307-estimate-screens (B334 part 1), "Shared rules".
import * as shared from "@jovi/shared";
import { describe, expect, it } from "vitest";
import { centsOfText } from ".";

describe("typed money", () => {
  it('Given "45", "$1,250.50", "0", "" and "12.345", when centsOfText reads them, then it gives 4500, 125050, 0, null and undefined, and the web\'s door gives the same function', () => {
    const texts = ["45", "$1,250.50", "0", "", "12.345"];
    const fromShared = (shared as { centsOfText?: typeof centsOfText }).centsOfText;

    const read = texts.map((text) => fromShared?.(text));

    expect(centsOfText).toBe(fromShared);
    expect(read).toEqual([4500, 125_050, 0, null, undefined]);
  });
});
