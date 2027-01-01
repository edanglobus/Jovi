// Spec: agent-os/specs/2026-12-28-1400-servlex-look (B959, picture 40): the total counts while you type.
import { describe, expect, it } from "vitest";
import { checkPricedForm, type PricedForm, type PricedSaved } from "./priced-form";
import { isPricedSaved, typedAmounts } from "./priced-totals";

const line = (text: string, quantity: string, price: string) => ({ text, quantity, price });
const form = (parts: Partial<PricedForm> = {}): PricedForm => ({
  lines: [line("Safe opening", "", "220")],
  taxPercent: "",
  note: "",
  ...parts,
});

describe("amounts while typing", () => {
  it("Given a price and no quantity, then it counts as one and the total is the price", () => {
    expect(typedAmounts(form())).toMatchObject({ lineCents: [22000], totalCents: 22000 });
  });

  it("Given two lines and a tax, then the tax is on both, half a cent up", () => {
    const typed = form({
      lines: [line("A", "3", "$10.05"), line("B", "1", "5")],
      taxPercent: "8.25",
    });
    expect(typedAmounts(typed)).toMatchObject({
      lineCents: [3015, 500],
      subtotalCents: 3515,
      taxCents: 290,
      totalCents: 3805,
    });
  });

  it("Given a price that can't be read yet, then that line has no amount and the rest still counts", () => {
    const typed = form({ lines: [line("A", "1", "12."), line("B", "x", "5"), line("C", "", "7")] });
    expect(typedAmounts(typed).lineCents.at(-1)).toBe(700);
    expect(typedAmounts(typed).lineCents[1]).toBeNull();
  });
});

describe("is there anything left to save", () => {
  const saved = {
    lines: [{ text: "Safe opening", quantity: 1, unitCents: 22000, totalCents: 22000 }],
    taxBasisPoints: 0,
    note: null,
  } as unknown as PricedSaved;
  const bodyOf = (typed: PricedForm) => {
    const checked = checkPricedForm(typed);
    if (!checked.ok) throw new Error("a good form");
    return checked.body;
  };

  it("Given the same said another way ($220 or 220.00, a blank line), then nothing is", () => {
    const typed = form({ lines: [line("Safe opening ", "1", "$220.00"), line("", "", "")] });
    expect(isPricedSaved(bodyOf(typed), saved)).toBe(true);
  });

  it("Given another price, tax, note or line, or nothing saved, then there is", () => {
    for (const typed of [
      form({ lines: [line("Safe opening", "1", "221")] }),
      form({ taxPercent: "8" }),
      form({ note: "With parts" }),
      form({ lines: [] }),
    ])
      expect(isPricedSaved(bodyOf(typed), saved)).toBe(false);
    expect(isPricedSaved(bodyOf(form()), null)).toBe(false);
  });
});
