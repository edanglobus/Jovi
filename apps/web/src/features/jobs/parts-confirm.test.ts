// Spec: agent-os/specs/2026-12-20-1926-web-amount-below-parts (B267, Web). The popup's numbers
// line and the code that opens it, in node. Assumed: partsConfirmText gives the numbers line.
import { describe, expect, it } from "vitest";
import { needsPartsConfirm, partsConfirmText } from "./parts-confirm";

describe("parts confirm words", () => {
  it("Given a refused save, when the popup's numbers are made, then parts come from the preview's partsCents and the amount from the cents that were sent (\"Parts $60.00, new amount $50.00.\")", () => {
    const partsCents = 6000;
    const sentCents = 5000;

    const words = partsConfirmText(partsCents, sentCents);

    expect(words).toBe("Parts $60.00, new amount $50.00.");
  });

  it('Given a new amount of $0.00 below the parts, when the popup shows, then it reads "new amount $0.00"', () => {
    const words = partsConfirmText(6000, 0);

    expect(words).toContain("new amount $0.00");
  });

  it("Given a Save answered 409 `parts_above_amount_not_confirmed`, when the code is read, then it opens the popup; other codes do not", () => {
    const codes = [
      "parts_above_amount_not_confirmed",
      "illegal_status_change",
      "not_found",
      "internal_error",
      null,
    ];

    const opens = codes.map((code) => needsPartsConfirm(code));

    expect(opens).toEqual([true, false, false, false, false]);
  });
});
