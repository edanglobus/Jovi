// Spec: agent-os/specs/2026-12-25-2350-paid-features/b677.md, "API". Counting: billing.repo.db.test.ts.
import { describe, expect, it } from "vitest";
import { createFakeDb } from "../../../../platform/db";
import { VendorCallInTransaction } from "../../../../platform/outside-transaction";
import { createBillingModule } from "../../index";

const OLIVE = "0193b6a0-7c00-7000-8000-0000000000a0";
const use = {
  businessId: "0193b6a0-7c00-7000-8000-00000000000a",
  feature: "address_search",
  key: "session",
} as const;

describe("billing module", () => {
  it("Given a person or the system named as the caller, when `take` and `giveBack` run, then each runs as that one", async () => {
    const db = createFakeDb((text) => [
      { answer: { outcome: text.includes("give_back") ? "given_back" : "taken" } },
    ]);
    const billing = createBillingModule({ db });

    await billing.take({ ...use, as: { userId: OLIVE } });
    await billing.giveBack({ ...use, as: { userId: OLIVE } });
    await billing.take({ ...use, as: "system" });
    await billing.giveBack({ ...use, as: "system" });

    expect(db.calls.map((call) => call.userId)).toEqual([OLIVE, OLIVE, "system", "system"]);
  });

  it("Given a call inside another transaction, when `take` or `giveBack` is asked, then its promise is refused and nothing is counted", async () => {
    const db = createFakeDb(() => [{ answer: { outcome: "taken" } }]);
    const billing = createBillingModule({ db });

    // Kept as promises: a plain throw here would fail the test, and miss a caller's `.catch`.
    const answers = await db.asSystem(async () => {
      const calls = [
        billing.take({ ...use, as: "system" }),
        billing.giveBack({ ...use, as: "system" }),
      ];
      return Promise.allSettled(calls);
    });

    expect(answers).toEqual([
      { status: "rejected", reason: expect.any(VendorCallInTransaction) },
      { status: "rejected", reason: expect.any(VendorCallInTransaction) },
    ]);
    expect(db.calls).toEqual([]);
  });
});
