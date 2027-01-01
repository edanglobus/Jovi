// Spec: agent-os/specs/2026-12-27-0140-eighteen-design-changes, 14

import { missingForClose } from "@jovi/shared";
import { describe, expect, it } from "vitest";
import { howOf, payAnswers, payWith, START_CLOSE } from "./close";

describe("missingForClose", () => {
  it("Given a close form, then it names what is still to fill in, and nothing once all is there", () => {
    const priced = { ...START_CLOSE, amount: "130.00" };
    const cash = { paymentMethod: "cash" } as const;

    expect(missingForClose(START_CLOSE)).toBe("priceAndHow");
    expect(missingForClose({ ...START_CLOSE, ...cash })).toBe("price");
    expect(missingForClose(priced)).toBe("how");
    expect(missingForClose({ ...priced, ...cash })).toBeNull();
  });
});

// B957: one press for each, as on the phone; nothing is hidden behind "Other".
describe("how they paid", () => {
  it("Given the answers, then they stand in the phone's order, and each press is a whole answer", () => {
    const answers = payAnswers();
    expect(answers.map(({ label }) => label)).toEqual([
      "Cash",
      "Card",
      "Zelle",
      "Venmo",
      "Check",
      "Not paid yet",
    ]);
    for (const { id } of answers) expect(howOf(payWith(START_CLOSE, id))).toBe(id);
  });

  it("Given Not paid yet and then Venmo, then only Venmo stands", () => {
    const now = payWith(payWith(START_CLOSE, "not_paid"), "venmo");
    expect(now).toMatchObject({ notPaid: false, paymentMethod: "venmo" });
  });
});
