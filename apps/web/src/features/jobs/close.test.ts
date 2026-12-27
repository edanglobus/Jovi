// Spec: agent-os/specs/2026-12-27-0140-eighteen-design-changes, 14

import { missingForClose } from "@jovi/shared";
import { describe, expect, it } from "vitest";
import { START_CLOSE } from "./close";

describe("missingForClose", () => {
  it("Given a close form, then it names what is still to fill in, and nothing once all is there", () => {
    const priced = { ...START_CLOSE, amount: "130.00" };
    const cash = { paymentMethod: "cash" } as const;

    expect(missingForClose(START_CLOSE)).toBe("priceAndHow");
    expect(missingForClose({ ...START_CLOSE, ...cash })).toBe("price");
    expect(missingForClose(priced)).toBe("how");
    expect(missingForClose({ ...priced, other: true })).toBe("which");
    expect(missingForClose({ ...priced, ...cash })).toBeNull();
  });
});
