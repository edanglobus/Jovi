// B323 application lines. Spec: agent-os/specs/2026-12-22-0130-delete-my-account
import type { AccountDeletion } from "@jovi/shared";
import { describe, expect, it } from "vitest";
import { deleteMyAccount, getAccountDeletion } from "./delete-account";
import type { AccountRepo, DeleteAccountOutcome } from "./ports";

const DANI = "0193b6a0-7c00-7000-8000-0000000003a1";
const BRIGHT_HOME = "0193b6a0-7c00-7000-8000-00000000030a";

function setup(deleted: DeleteAccountOutcome, reading?: AccountDeletion) {
  const calls: string[] = [];
  const account: AccountRepo = {
    deletion: async (userId) => {
      calls.push(`read ${userId}`);
      return reading ?? { canDelete: true, businesses: [] };
    },
    delete: async (userId) => {
      calls.push(`delete ${userId}`);
      return deleted;
    },
  };
  return { read: getAccountDeletion({ account }), remove: deleteMyAccount({ account }), calls };
}

describe("getAccountDeletion", () => {
  it("Given Dani is owed $85 by Bright Home, when she reads her account deletion, then Bright Home shows one balance with her id and 8500 cents and canDelete is false", async () => {
    const reading: AccountDeletion = {
      canDelete: false,
      businesses: [
        {
          businessId: BRIGHT_HOME,
          name: "Bright Home",
          closes: false,
          balances: [{ techId: DANI, techName: "Dani", balanceCents: 8500 }],
          startedJobs: 0,
        },
      ],
    };
    const { read, calls } = setup({ outcome: "open_balance" }, reading);
    expect(await read(DANI)).toEqual(reading);
    expect(calls).toEqual([`read ${DANI}`]);
  });
});

describe("deleteMyAccount", () => {
  it("Given Dani can delete, when she deletes her account, then she gets deletedAt and no closed businesses", async () => {
    const { remove, calls } = setup({
      outcome: "deleted",
      deletedAt: "2026-12-22T09:30:00.000Z",
      closedBusinessIds: [],
    });
    expect(await remove(DANI)).toEqual({
      ok: true,
      value: { deletedAt: "2026-12-22T09:30:00.000Z", closedBusinessIds: [] },
    });
    expect(calls).toEqual([`delete ${DANI}`]);
  });

  it("Given Dani is owed $85 by Bright Home, when she deletes her account, then the error is open_balance", async () => {
    const { remove } = setup({ outcome: "open_balance" });
    expect(await remove(DANI)).toEqual({ ok: false, error: "open_balance" });
  });

  it("Given Dani has a job arrived, when she deletes her account, then the error is started_job", async () => {
    const { remove } = setup({ outcome: "started_job" });
    expect(await remove(DANI)).toEqual({ ok: false, error: "started_job" });
  });
});
