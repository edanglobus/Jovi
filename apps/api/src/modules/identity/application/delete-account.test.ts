// B323 application lines. Spec: agent-os/specs/2026-12-22-0130-delete-my-account
// B391 (the emailed code): agent-os/specs/2026-12-22-1804-delete-account-code. The use case is
// deleteMyAccount({ account, store, logins, hmac })(userId, code, ip); the repo runs the code
// check on its own transaction: account.delete(userId, { addressHmac, isRight(tx) } | null).
import type { AccountDeletion } from "@jovi/shared";
import { describe, expect, it } from "vitest";
import { deleteMyAccount, getAccountDeletion } from "./delete-account";
import type { AccountRepo, DeleteAccountOutcome, EmailCodeRow, LimitsHmac } from "./ports";

const DANI = "0193b6a0-7c00-7000-8000-0000000003a1";
const BRIGHT_HOME = "0193b6a0-7c00-7000-8000-00000000030a";
const DANI_EMAIL = "dani@example.com";
const CODE = "123456";
const WRONG_CODE = "654321";
const IP = "1.2.3.4";
/** HMAC stand-in: readable, and the same in and out. */
const hmac = Object.assign((kind: string, value: string) => `${kind}:${value}`, {
  same: (a: string, b: string) => a === b,
}) as LimitsHmac;

/** Dani with a live account deletion code. The repo answers like identity.delete_my_account. */
function setup(deleted: DeleteAccountOutcome, reading?: AccountDeletion) {
  const calls: string[] = [];
  const store = { tryVerifyCall: async () => true };
  const logins = {
    loginOf: async (userId: string) =>
      userId === DANI ? { email: DANI_EMAIL, username: null, passwordHash: null } : null,
  };
  const addressHmac = hmac("email", DANI_EMAIL);
  const saved: EmailCodeRow = {
    id: "dani-code",
    purpose: "account_delete",
    addressHmac,
    ipHmac: hmac("ip", IP),
    codeHmac: hmac("code", CODE),
    wrongTries: 0,
    createdAt: new Date(),
    expiresAt: new Date(Date.now() + 600_000),
    usedAt: null,
    replacedAt: null,
    userId: DANI,
  };
  const account: AccountRepo = {
    deletion: async (userId) => {
      calls.push(`read ${userId}`);
      return reading ?? { canDelete: true, businesses: [] };
    },
    delete: async (userId, code) => {
      calls.push(`delete ${userId}`);
      if (!code) return { outcome: "code_invalid" };
      const right = await code.isRight({
        newest: async () =>
          saved.addressHmac === code.addressHmac && saved.userId === userId ? saved : null,
        addWrongTry: async (id) => {
          if (id === saved.id) saved.wrongTries += 1;
        },
        markUsed: async () => undefined,
      });
      return right ? deleted : { outcome: "code_invalid" };
    },
  };
  const removeWith = deleteMyAccount({ account, store, logins, hmac });
  return {
    read: getAccountDeletion({ account }),
    remove: (userId: string, code = CODE) => removeWith(userId, code, IP),
    calls,
    saved,
  };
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

  it("Given Dani is owed $85, when she deletes her account with a wrong code, then she gets 422 code_invalid", async () => {
    const { remove, saved } = setup({ outcome: "open_balance" });

    const answer = await remove(DANI, WRONG_CODE);

    expect(answer).toEqual({ ok: false, error: "code_invalid" });
    expect(saved.wrongTries).toBe(1);
  });
});
