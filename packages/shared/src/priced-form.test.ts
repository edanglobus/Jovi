// Spec: agent-os/specs/2026-12-23-2230-web-create-invoice (B562), the form an estimate and an invoice share.
// Fields and their problems: estimate-form.test.ts.
import { describe, expect, it } from "vitest";
import {
  checkPricedForm,
  EMPTY_PRICED_LINE,
  type PricedForm,
  pricedAmountsChanged,
  pricedForm,
  pricedFormChanged,
} from "./index";

const saved = {
  lines: [{ text: "Rekey cylinder", quantity: 2, unitCents: 4500, totalCents: 9000 }],
  taxBasisPoints: 825,
  note: "Thank you",
};

describe("the priced form", () => {
  it("Given what is saved, when it is read as text and checked, then the body holds the same items, tax and note", () => {
    const form = pricedForm(saved);

    expect(form).toEqual({
      lines: [{ text: "Rekey cylinder", quantity: "2", price: "$45.00" }],
      taxPercent: "8.25%",
      note: "Thank you",
    });
    expect(checkPricedForm(form)).toEqual({
      ok: true,
      body: {
        lines: [{ text: "Rekey cylinder", quantity: 2, unitCents: 4500 }],
        taxBasisPoints: 825,
        note: "Thank you",
      },
    });
    expect(pricedForm(null).lines).toEqual([EMPTY_PRICED_LINE]);
  });

  it("Given a changed note, when it is compared, then the form changed and its amounts did not; a changed item or tax changes both", () => {
    const form = pricedForm(saved);
    const line = form.lines[0] ?? EMPTY_PRICED_LINE;

    const cases: [PricedForm, boolean, boolean][] = [
      [form, false, false],
      [{ ...form, note: "Thanks" }, true, false],
      [{ ...form, taxPercent: "9" }, true, true],
      [{ ...form, lines: [{ ...line, price: "50" }] }, true, true],
    ];

    for (const [typed, isChanged, areAmountsChanged] of cases) {
      expect(pricedFormChanged(typed, saved)).toBe(isChanged);
      expect(pricedAmountsChanged(typed, saved)).toBe(areAmountsChanged);
    }
  });
});
