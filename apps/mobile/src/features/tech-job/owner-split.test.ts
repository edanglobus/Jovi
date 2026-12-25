// Spec: agent-os/specs/2026-12-26-0500-phone-owner-close (B522): the split in an owner's words.
import type { ClosePreview, JobClose } from "@jovi/shared";
import { describe, expect, it } from "vitest";
import { ownerClosedLines, ownerSplitWords } from "./owner-split";

const preview = (over: Partial<ClosePreview>): ClosePreview => ({
  amountCents: 10_000,
  partsCents: 0,
  techPartsCents: 0,
  paidTo: "business",
  techPercent: 35,
  techCutCents: 3_500,
  techShareCents: 3_500,
  businessShareCents: 6_500,
  balanceChangeCents: 3_500,
  ...over,
});
const lines = (over: Partial<ClosePreview>) =>
  ownerSplitWords(preview(over), "Dani").lines.map(({ label, amount }) => `${label} ${amount}`);
const note = (over: Partial<ClosePreview>) => ownerSplitWords(preview(over), "Dani").note;
const techParts = { partsCents: 2_000, techPartsCents: 2_000 };
const loss = { techCutCents: -700, techShareCents: -700, businessShareCents: -1_300 };

describe("ownerSplitWords", () => {
  it.each([
    [
      "the tech has the money",
      { paidTo: "tech" as const },
      ["Dani keeps $35.00", "Dani gives you $65.00"],
    ],
    ["the business has it", {}, ["You give Dani $35.00", "You keep $65.00"]],
    [
      "it paid for parts too",
      { partsCents: 2_000 },
      ["You give Dani $35.00", "Your share with your parts back $65.00"],
    ],
    [
      "a loss, the tech has it",
      { ...loss, paidTo: "tech" as const },
      ["Dani pays on top $7.00", "You give Dani $13.00"],
    ],
    ["a loss, the business has it", loss, ["Dani gives you $7.00", "You pay on top $13.00"]],
  ])("Given %s, then each line says who gives what, never with a minus", (_, over, expected) => {
    expect(lines(over)).toEqual(expected);
  });

  it("Given a cut or a loss, with or without the tech's parts, then the note explains the tech's money", () => {
    expect([note({}), note(loss), note(techParts), note({ ...loss, ...techParts })]).toEqual([
      "Dani gets 35%: $35.00",
      "Dani pays 35% of the loss: $7.00",
      "Dani gets $20.00 back for parts, plus 35%: $35.00",
      "Dani gets $20.00 back for parts, minus 35% of the loss: $7.00",
    ]);
  });
});

// Spec: agent-os/specs/2026-12-25-2300-owner-no-split (B641)
describe("a job another owner did", () => {
  const none = {
    techPercent: 0,
    techCutCents: 0,
    techShareCents: 0,
    businessShareCents: 10_000,
    balanceChangeCents: 0,
  };

  it("Given no split, then one line gives the whole amount to the business, before and after the close", () => {
    const closed = ownerClosedLines(
      { money: { ...preview(none), parts: [] } } as unknown as JobClose,
      "Dani",
    );

    expect(lines(none)).toEqual(["Goes to the business $100.00"]);
    expect(note(none)).toBe("No split: all of it goes to the business.");
    expect(closed.map(({ label, amount }) => `${label} ${amount}`)).toEqual([
      "Customer paid $100.00",
      "Goes to the business $100.00",
    ]);
  });
});

describe("ownerClosedLines", () => {
  const saved = (paidBy: "tech" | "business") =>
    ({
      money: {
        ...preview({ partsCents: 1_000 }),
        paymentMethod: "cash",
        parts: [{ name: "Lock", unitCostCents: 1_000, quantity: 1, totalCents: 1_000, paidBy }],
      },
    }) as unknown as JobClose;

  it("Given the business paid a part, then its share says it holds the parts", () => {
    const labels = (paidBy: "tech" | "business") =>
      ownerClosedLines(saved(paidBy), "Dani").map(({ label }) => label);

    expect(labels("business")).toEqual([
      "Customer paid",
      "You give Dani",
      "Your share with your parts back",
    ]);
    expect(labels("tech")).toEqual(["Customer paid", "You give Dani", "You keep"]);
  });

  it("Given no money was saved, then there are no lines", () => {
    expect(ownerClosedLines({ money: null } as unknown as JobClose, "Dani")).toEqual([]);
  });
});
