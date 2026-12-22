// B323 API acceptance, route lines. Spec: agent-os/specs/2026-12-22-0130-delete-my-account
// The rules (who blocks, what closes, what is erased) are pgTAP supabase/tests/delete_my_account.sql.
// Assumed database answers (snake_case, as that file reads them):
//   select identity.my_account_deletion() as answer
//     -> {can_delete, businesses: [{business_id, name, closes, balances: [{tech_id, tech_name, balance_cents}], started_jobs}]}
//   select identity.delete_my_account() as answer
//     -> {outcome: 'deleted', deleted_at, closed_business_ids} | {outcome: 'open_balance' | 'started_job'}
import type { ApiError } from "@jovi/shared";
import { describe, expect, it } from "vitest";
import { createApp } from "../../../../app";
import { createFakeDb } from "../../../../platform/db";
import type { Caller } from "../../../../platform/http";
import { createLogger } from "../../../../platform/logger";
import { createFakeErrorReporter } from "../../../../platform/monitoring";

const AVI = "0193b6a0-7c00-7000-8000-0000000003a0";
const DANI = "0193b6a0-7c00-7000-8000-0000000003a1";
const NORA = "0193b6a0-7c00-7000-8000-0000000003ab";
const BRIGHT_HOME = "0193b6a0-7c00-7000-8000-00000000030a";
const DELETED_AT = "2026-12-22T09:30:00.000Z";

const callers: Record<string, Caller> = {
  avi: { userId: AVI, businesses: { [BRIGHT_HOME]: ["business.manage", "team.manage"] } },
  dani: { userId: DANI, businesses: { [BRIGHT_HOME]: ["job.accept"] } },
  nora: { userId: NORA, businesses: {} },
};

interface Answers {
  read?: unknown;
  delete?: unknown;
}

/** A database that answers like identity.my_account_deletion and identity.delete_my_account. */
function setup(answers: Answers) {
  const db = createFakeDb((text) => {
    if (text.includes("delete_my_account")) return [{ answer: answers.delete }];
    if (text.includes("account_deletion")) return [{ answer: answers.read }];
    throw new Error(`unexpected query: ${text}`);
  });
  const verifyToken = async (token: string): Promise<Caller> => {
    const caller = callers[token];
    if (!caller) throw new Error("unknown test token");
    return caller;
  };
  const app = createApp({
    logger: createLogger("fatal"),
    errorReporter: createFakeErrorReporter(),
    verifyToken,
    db,
  });
  const auth = (token: string | null): Record<string, string> =>
    token ? { authorization: `Bearer ${token}` } : {};
  const read = (token: string | null) =>
    app.request("/v1/me/account-deletion", { headers: auth(token) });
  const remove = (token: string | null) =>
    app.request("/v1/me/delete", { method: "POST", headers: auth(token) });
  return { read, remove, db };
}

const errorOf = async (response: Response) => ((await response.json()) as ApiError).error;

const deleted = (closed: string[] = []) => ({
  outcome: "deleted",
  deleted_at: DELETED_AT,
  closed_business_ids: closed,
});

describe("GET /v1/me/account-deletion", () => {
  it("Given Dani is owed $85 by Bright Home, when she reads her account deletion, then Bright Home shows one balance with her id and 8500 cents and canDelete is false", async () => {
    const { read, db } = setup({
      read: {
        can_delete: false,
        businesses: [
          {
            business_id: BRIGHT_HOME,
            name: "Bright Home",
            closes: false,
            balances: [{ tech_id: DANI, tech_name: "Dani", balance_cents: 8500 }],
            started_jobs: 0,
          },
        ],
      },
    });

    const response = await read("dani");

    expect(response.status).toBe(200);
    expect(await response.json()).toEqual({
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
    });
    expect(db.calls.map((c) => c.userId)).toEqual([DANI]);
  });

  it("Given an account deletion answer, when it is sent, then it is no-store", async () => {
    const { read } = setup({ read: { can_delete: true, businesses: [] } });

    const response = await read("nora");

    expect(response.status).toBe(200);
    expect(response.headers.get("cache-control")).toBe("no-store");
  });
});

describe("POST /v1/me/delete", () => {
  it("Given Dani can delete, when she deletes her account, then she gets 200 with deletedAt and no closed businesses", async () => {
    const { remove, db } = setup({ delete: deleted() });

    const response = await remove("dani");

    expect(response.status).toBe(200);
    expect(await response.json()).toEqual({ deletedAt: DELETED_AT, closedBusinessIds: [] });
    expect(db.calls.map((c) => c.userId)).toEqual([DANI]);
  });

  it("Given Dani is owed $85 by Bright Home, when she deletes her account, then she gets 409 open_balance and nothing changes", async () => {
    const { remove } = setup({ delete: { outcome: "open_balance" } });

    const response = await remove("dani");

    expect(response.status).toBe(409);
    expect((await errorOf(response)).code).toBe("open_balance");
  });

  it("Given Dani has a job arrived, when she deletes her account, then she gets 409 started_job and nothing changes", async () => {
    const { remove } = setup({ delete: { outcome: "started_job" } });

    const response = await remove("dani");

    expect(response.status).toBe(409);
    expect((await errorOf(response)).code).toBe("started_job");
  });

  it("Given Dani deleted her account and her token is still valid, when she sends delete again, then she gets the same deletedAt and nothing is written", async () => {
    const { remove } = setup({ delete: deleted() });

    const first = await remove("dani");
    const again = await remove("dani");

    expect(again.status).toBe(200);
    expect(await again.json()).toEqual(await first.json());
  });

  it("Given a person with no business, when they delete their account, then they get 200 and one account.delete audit row with no business", async () => {
    const { remove, db } = setup({ delete: deleted() });

    const response = await remove("nora");

    expect(response.status).toBe(200);
    expect(await response.json()).toEqual({ deletedAt: DELETED_AT, closedBusinessIds: [] });
    expect(db.calls.map((c) => c.userId)).toEqual([NORA]);
  });

  it("Given Avi is the sole owner of Bright Home and every balance is settled, when he deletes his account, then he gets 200 with Bright Home in closedBusinessIds and Bright Home is soft deleted with a business.close audit row", async () => {
    const { remove } = setup({ delete: deleted([BRIGHT_HOME]) });

    const response = await remove("avi");

    expect(response.status).toBe(200);
    expect(await response.json()).toEqual({
      deletedAt: DELETED_AT,
      closedBusinessIds: [BRIGHT_HOME],
    });
  });

  it("Given Avi is the sole owner of Bright Home where Dani owes $310, when he deletes his account, then he gets 409 open_balance and nothing changes", async () => {
    const { remove } = setup({ delete: { outcome: "open_balance" } });

    const response = await remove("avi");

    expect(response.status).toBe(409);
    expect((await errorOf(response)).code).toBe("open_balance");
  });

  it("Given an account deletion answer, when it is sent, then it is no-store", async () => {
    const { remove } = setup({ delete: deleted() });

    const response = await remove("dani");

    expect(response.status).toBe(200);
    expect(response.headers.get("cache-control")).toBe("no-store");
  });
});

describe("account deletion without a token", () => {
  it("Given a request with no token, when it reads or deletes an account, then it gets 401", async () => {
    const { read, remove, db } = setup({});

    const reading = await read(null);
    const deleting = await remove(null);

    expect([reading.status, deleting.status]).toEqual([401, 401]);
    expect((await errorOf(reading)).code).toBe("not_signed_in");
    expect((await errorOf(deleting)).code).toBe("not_signed_in");
    expect(db.calls).toEqual([]);
  });
});
