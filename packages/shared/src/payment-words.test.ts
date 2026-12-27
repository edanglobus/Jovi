import { describe, expect, it } from "vitest";
import { paymentMethods, paymentMethodWords } from "./index";

describe("payment method words", () => {
  it("given the shared list, when it is read, then it has Cash, Card, Check, Zelle and Venmo, one for each payment method", () => {
    const list = paymentMethodWords;

    const methods = Object.keys(list ?? {});

    expect(list).toEqual({
      cash: "Cash",
      card: "Card",
      check: "Check",
      zelle: "Zelle",
      venmo: "Venmo",
    });
    expect(methods.sort()).toEqual([...paymentMethods].sort());
  });
});
