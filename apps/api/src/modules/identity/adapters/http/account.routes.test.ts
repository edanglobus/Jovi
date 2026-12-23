// B323 API acceptance, route lines. Spec: agent-os/specs/2026-12-22-0130-delete-my-account
// The rules (who blocks, what closes, what is erased) are pgTAP supabase/tests/delete_my_account.sql.
// Assumed database answers (snake_case, as that file reads them):
//   select identity.my_account_deletion() as answer
//     -> {can_delete, businesses: [{business_id, name, closes, balances: [{tech_id, tech_name, balance_cents}], started_jobs}]}
//   select identity.delete_my_account($1) as answer, $1 = the emailed code was right (B391)
//     -> {outcome: 'deleted', deleted_at, closed_business_ids}
//        | {outcome: 'open_balance' | 'started_job' | 'code_invalid'}
// B391 route lines (the emailed code): agent-os/specs/2026-12-22-1804-delete-account-code. Lines on
// saved rows, rollbacks and races are account.routes.db.test.ts.
// B411 lines on the delete code (limits per purpose): agent-os/specs/2026-12-22-2104-email-code-caps.

import { createHmac } from "node:crypto";
import type { ApiError } from "@jovi/shared";
import { PRODUCT_NAME } from "@jovi/shared";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { createApp } from "../../../../app";
import { createFakeEmailSender, type EmailSender } from "../../../../integrations/email";
import { createFakeDb } from "../../../../platform/db";
import type { Caller } from "../../../../platform/http";
import type { LogFields, Logger } from "../../../../platform/logger";
import { createFakeErrorReporter } from "../../../../platform/monitoring";
import { noWait } from "../../../../platform/testing";
import { createMemoryEmailCodeStore, createMemoryUserLoginStore } from "../../index";

const AVI = "0193b6a0-7c00-7000-8000-0000000003a0";
const DANI = "0193b6a0-7c00-7000-8000-0000000003a1";
const NORA = "0193b6a0-7c00-7000-8000-0000000003ab";
const PIA = "0193b6a0-7c00-7000-8000-0000000003ac";
const BRIGHT_HOME = "0193b6a0-7c00-7000-8000-00000000030a";
const DELETED_AT = "2026-12-22T09:30:00.000Z";
const NOW = Date.parse(DELETED_AT);
const MINUTE = 60_000;
const DANI_EMAIL = "dani@example.com";
const IP = "1.2.3.4";
const SECRET = "test-limits-hmac-secret-0123456789abcdef";
const hmac = (kind: string, value: string) =>
  createHmac("sha256", SECRET).update(`${kind}:${value}`).digest("hex");
/** A 6-digit code that is surely not this one. */
const notThe = (code: string) => (code === "111111" ? "222222" : "111111");

const callers: Record<string, Caller> = {
  avi: { userId: AVI, businesses: { [BRIGHT_HOME]: ["business.manage", "team.manage"] } },
  dani: { userId: DANI, businesses: { [BRIGHT_HOME]: ["job.accept"] } },
  nora: { userId: NORA, businesses: {} },
  // No login email.
  pia: { userId: PIA, businesses: {} },
};

interface Answers {
  read?: unknown;
  delete?: unknown;
}

/** Keeps every log line, with the fields bound to it. */
function captureLogger() {
  const lines: { message: string; fields: LogFields }[] = [];
  const make = (bound: LogFields): Logger => {
    const write = (message: string, fields?: LogFields): void => {
      lines.push({ message, fields: { ...bound, ...fields } });
    };
    return {
      debug: write,
      info: write,
      warn: write,
      error: write,
      fatal: write,
      child: (fields) => make({ ...bound, ...fields }),
    };
  };
  return { logger: make({}), lines };
}

/**
 * A database that answers like identity.my_account_deletion, identity.delete_my_account and the
 * code functions of a delete, on the same rows as the memory stores.
 */
function setup(answers: Answers, options: { email?: EmailSender } = {}) {
  const codes = createMemoryEmailCodeStore();
  const logins = createMemoryUserLoginStore([
    { userId: AVI, email: "avi@example.com" },
    { userId: DANI, email: DANI_EMAIL },
    { userId: NORA, email: "nora@example.com" },
  ]);
  const deletedIds = new Set<string>();
  const email = createFakeEmailSender();
  const { logger, lines } = captureLogger();

  const newestCode = ([purpose, addressHmac, userId]: readonly unknown[]) =>
    codes.codes
      .filter(
        (row) =>
          row.purpose === purpose &&
          row.addressHmac === addressHmac &&
          (row.userId ?? null) === (userId ?? null),
      )
      .slice(-1)
      .map((row) => ({
        id: row.id,
        purpose: row.purpose,
        address_hmac: row.addressHmac,
        ip_hmac: row.ipHmac,
        code_hmac: row.codeHmac,
        wrong_tries: row.wrongTries,
        created_at: row.createdAt,
        expires_at: row.expiresAt,
        used_at: row.usedAt,
        replaced_at: row.replacedAt,
        user_id: row.userId ?? null,
      }));
  const addWrongTry = (id: unknown) => {
    const row = codes.codes.find((code) => code.id === id);
    if (row && row.wrongTries < 5) row.wrongTries += 1;
  };
  const deleteAccount = (userId: string, codeOk: unknown) => {
    if (codeOk !== true && !deletedIds.has(userId)) return { outcome: "code_invalid" };
    const answer = answers.delete as { outcome: string };
    if (answer.outcome === "deleted") {
      deletedIds.add(userId);
      const login = logins.logins.find((row) => row.userId === userId);
      if (login) login.removed = true;
      codes.codes.splice(
        0,
        codes.codes.length,
        ...codes.codes.filter((row) => row.userId !== userId),
      );
    }
    return answer;
  };
  const db = createFakeDb((text, params) => {
    if (text.includes("delete_my_account")) {
      if (params.length !== 1) throw new Error("jovi_api may not run delete_my_account()");
      return [{ answer: deleteAccount(db.calls.at(-1)?.userId ?? "", params[0]) }];
    }
    if (text.includes("account_deletion")) return [{ answer: answers.read }];
    if (text.includes("email_newest_code")) return newestCode(params);
    if (text.includes("email_add_wrong_try")) {
      addWrongTry(params[0]);
      return [];
    }
    throw new Error(`unexpected query: ${text}`);
  });
  const verifyToken = async (token: string): Promise<Caller> => {
    const caller = callers[token];
    if (!caller) throw new Error("unknown test token");
    return caller;
  };
  const app = createApp({
    logger,
    errorReporter: createFakeErrorReporter(),
    verifyToken,
    db,
    email: options.email ?? email,
    emailCodes: codes,
    userLogins: logins,
    leakedPasswords: { isLeaked: async () => false },
    trustedProxyCount: 1,
    limitsHmacSecret: SECRET,
    sleep: noWait,
  });
  const auth = (token: string | null, ip = IP): Record<string, string> => ({
    "x-forwarded-for": ip,
    ...(token ? { authorization: `Bearer ${token}` } : {}),
  });
  const post = (path: string, token: string | null, body?: unknown, ip = IP) =>
    app.request(path, {
      method: "POST",
      headers: { "content-type": "application/json", ...auth(token, ip) },
      ...(body === undefined ? {} : { body: JSON.stringify(body) }),
    });
  const read = (token: string | null) =>
    app.request("/v1/me/account-deletion", { headers: auth(token) });
  const askCode = (token: string | null) => post("/v1/me/delete/codes", token);
  // With no token, as anyone can: each call its own IP, so the IP cap stays out of the way.
  let strangers = 0;
  const strangerIp = () => `10.4.11.${++strangers}`;
  const askSignUpCode = (address = DANI_EMAIL) =>
    post("/auth/sign-up/codes", null, { email: address }, strangerIp());
  const askReset = (name = DANI_EMAIL) =>
    post("/auth/password-resets", null, { name }, strangerIp());
  const remove = (token: string | null, code: string) => post("/v1/me/delete", token, { code });
  const lastCode = () => email.sent.at(-1)?.text.match(/\b(\d{6})\b/)?.[1] ?? "no code sent";
  /** Asks for a code and gives it, as read in the email. */
  const codeFor = async (token: string) => {
    const asked = await askCode(token);
    expect(asked.status, await asked.clone().text()).toBe(202);
    return lastCode();
  };
  const removeWithCode = async (token: string) => remove(token, await codeFor(token));
  /** Saves a code row to Dani's login email (or another address), as if asked for earlier. */
  const seedCode = (
    row: {
      purpose: "sign_up" | "password_reset" | "email_change";
      userId?: string;
      code: string;
      address?: string;
    },
    createdAt = NOW,
  ) =>
    codes.codes.push({
      id: `seed-${codes.codes.length}`,
      purpose: row.purpose,
      addressHmac: hmac("email", row.address ?? DANI_EMAIL),
      ipHmac: hmac("ip", "9.9.9.9"),
      codeHmac: hmac("code", row.code),
      wrongTries: 0,
      createdAt: new Date(createdAt),
      expiresAt: new Date(createdAt + 10 * MINUTE),
      usedAt: null,
      replacedAt: null,
      userId: row.userId ?? null,
    });
  return {
    read,
    post,
    askCode,
    askSignUpCode,
    askReset,
    remove,
    codeFor,
    removeWithCode,
    seedCode,
    db,
    codes,
    logins,
    email,
    lines,
    deletedIds,
  };
}

type Setup = ReturnType<typeof setup>;

/** Who ran the delete function, in order. */
const deletesBy = (db: Setup["db"]) =>
  db.calls.filter((c) => c.text.includes("delete_my_account")).map((c) => c.userId);
const usersOf = (db: Setup["db"]) => [...new Set(db.calls.map((c) => c.userId))];

async function expectCodeInvalid(response: Response, deletedIds: Set<string>) {
  expect(response.status, await response.clone().text()).toBe(422);
  expect((await errorOf(response)).code).toBe("code_invalid");
  expect([...deletedIds]).toEqual([]);
}

beforeEach(() => {
  vi.useFakeTimers({ toFake: ["Date"] });
  vi.setSystemTime(NOW);
});

afterEach(() => {
  vi.useRealTimers();
});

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
    const { removeWithCode, db } = setup({ delete: deleted() });

    const response = await removeWithCode("dani");

    expect(response.status).toBe(200);
    expect(await response.json()).toEqual({ deletedAt: DELETED_AT, closedBusinessIds: [] });
    expect(deletesBy(db)).toEqual([DANI]);
    expect(usersOf(db)).toEqual([DANI]);
  });

  it("Given Dani is owed $85 by Bright Home, when she deletes her account, then she gets 409 open_balance and nothing changes", async () => {
    const { removeWithCode } = setup({ delete: { outcome: "open_balance" } });

    const response = await removeWithCode("dani");

    expect(response.status).toBe(409);
    expect((await errorOf(response)).code).toBe("open_balance");
  });

  it("Given Dani has a job arrived, when she deletes her account, then she gets 409 started_job and nothing changes", async () => {
    const { removeWithCode } = setup({ delete: { outcome: "started_job" } });

    const response = await removeWithCode("dani");

    expect(response.status).toBe(409);
    expect((await errorOf(response)).code).toBe("started_job");
  });

  it("Given Dani deleted her account and her token is still valid, when she sends delete again, then she gets the same deletedAt and nothing is written", async () => {
    const { codeFor, remove } = setup({ delete: deleted() });
    const code = await codeFor("dani");

    const first = await remove("dani", code);
    const again = await remove("dani", code);

    expect(first.status).toBe(200);
    expect(again.status).toBe(200);
    expect(await again.json()).toEqual(await first.json());
  });

  it("Given a person with no business, when they delete their account, then they get 200 and one account.delete audit row with no business", async () => {
    const { removeWithCode, db } = setup({ delete: deleted() });

    const response = await removeWithCode("nora");

    expect(response.status).toBe(200);
    expect(await response.json()).toEqual({ deletedAt: DELETED_AT, closedBusinessIds: [] });
    expect(deletesBy(db)).toEqual([NORA]);
    expect(usersOf(db)).toEqual([NORA]);
  });

  it("Given Avi is the sole owner of Bright Home and every balance is settled, when he deletes his account, then he gets 200 with Bright Home in closedBusinessIds and Bright Home is soft deleted with a business.close audit row", async () => {
    const { removeWithCode } = setup({ delete: deleted([BRIGHT_HOME]) });

    const response = await removeWithCode("avi");

    expect(response.status).toBe(200);
    expect(await response.json()).toEqual({
      deletedAt: DELETED_AT,
      closedBusinessIds: [BRIGHT_HOME],
    });
  });

  it("Given Avi is the sole owner of Bright Home where Dani owes $310, when he deletes his account, then he gets 409 open_balance and nothing changes", async () => {
    const { removeWithCode } = setup({ delete: { outcome: "open_balance" } });

    const response = await removeWithCode("avi");

    expect(response.status).toBe(409);
    expect((await errorOf(response)).code).toBe("open_balance");
  });

  it("Given an account deletion answer, when it is sent, then it is no-store", async () => {
    const { removeWithCode } = setup({ delete: deleted() });

    const response = await removeWithCode("dani");

    expect(response.status).toBe(200);
    expect(response.headers.get("cache-control")).toBe("no-store");
  });
});

describe("account deletion without a token", () => {
  it("Given a request with no token, when it reads or deletes an account, then it gets 401", async () => {
    const { read, remove, db } = setup({});

    const reading = await read(null);
    const deleting = await remove(null, "123456");

    expect([reading.status, deleting.status]).toEqual([401, 401]);
    expect((await errorOf(reading)).code).toBe("not_signed_in");
    expect((await errorOf(deleting)).code).toBe("not_signed_in");
    expect(db.calls).toEqual([]);
  });
});

describe("POST /v1/me/delete/codes", () => {
  it("Given Dani is logged in, when she asks for an account deletion code, then she gets 202 with resendAfterSeconds 30 and expiresInSeconds 600 and one email with a 6-digit code goes to her login email", async () => {
    const { askCode, email } = setup({});

    const response = await askCode("dani");

    expect(response.status).toBe(202);
    expect(await response.json()).toEqual({ resendAfterSeconds: 30, expiresInSeconds: 600 });
    expect(email.sent.map((m) => m.to)).toEqual([DANI_EMAIL]);
    expect(email.sent[0]?.text).toMatch(/\b\d{6}\b/);
  });

  it("Given the account deletion email, when it is read, then it says the code deletes the account and what to do if she did not ask, and the subject has no code", async () => {
    const { codeFor, email } = setup({});

    const code = await codeFor("dani");

    const [message] = email.sent;
    expect(message?.text).toContain(`Your ${PRODUCT_NAME} code to delete your account is ${code}`);
    expect(message?.text).toContain(
      "If you did not ask for it, someone may be logged in as you: change your password.",
    );
    expect(message?.subject).not.toMatch(/\d/);
  });

  it("Given the account deletion email, when it is read, then it says never to share the code and that a business where she is the only owner closes too", async () => {
    const { codeFor, email } = setup({});

    await codeFor("dani");

    const [message] = email.sent;
    expect(message?.text).toContain("Never share this code.");
    expect(message?.text).toContain("A business where you are the only owner closes too.");
  });

  it("Given Dani asked for a code less than 30 seconds ago, when she asks again, then she gets 429 resend_too_soon and no email goes out", async () => {
    const { codeFor, askCode, email } = setup({});
    await codeFor("dani");
    vi.setSystemTime(NOW + 29_000);

    const response = await askCode("dani");

    expect(response.status).toBe(429);
    expect((await errorOf(response)).code).toBe("resend_too_soon");
    expect(email.sent).toHaveLength(1);
  });

  it("Given the email vendor fails, when Dani asks for a code, then she gets 503 email_unavailable", async () => {
    const { askCode } = setup(
      {},
      {
        email: {
          send: async () => {
            throw new Error("vendor down");
          },
        },
      },
    );

    const response = await askCode("dani");

    expect(response.status).toBe(503);
    expect((await errorOf(response)).code).toBe("email_unavailable");
  });

  it("Given Dani owes $40, when she asks for an account deletion code, then she still gets 202", async () => {
    const { askCode, email } = setup({
      read: {
        can_delete: false,
        businesses: [
          {
            business_id: BRIGHT_HOME,
            name: "Bright Home",
            closes: false,
            balances: [{ tech_id: DANI, tech_name: "Dani", balance_cents: -4000 }],
            started_jobs: 0,
          },
        ],
      },
      delete: { outcome: "open_balance" },
    });

    const response = await askCode("dani");

    expect(response.status).toBe(202);
    expect(email.sent).toHaveLength(1);
  });

  it("Given a person with no login email, when they ask for an account deletion code, then they get 409 no_login_email and nothing is counted or sent", async () => {
    const { askCode, codes, email } = setup({});

    const response = await askCode("pia");

    expect(response.status).toBe(409);
    expect((await errorOf(response)).code).toBe("no_login_email");
    expect(codes.codes).toEqual([]);
    expect(email.sent).toEqual([]);
  });

  it("Given a request with no token, when it asks for an account deletion code, then it gets 401", async () => {
    const { askCode, codes, email } = setup({});

    const response = await askCode(null);

    expect(response.status).toBe(401);
    expect((await errorOf(response)).code).toBe("not_signed_in");
    expect(codes.codes).toEqual([]);
    expect(email.sent).toEqual([]);
    // The same request with a token is served: the 401 is the route's, not a missing path.
    expect((await askCode("dani")).status).toBe(202);
  });
});

/** Asks 5 times, 31 seconds apart, so only the hourly cap can refuse the next one. */
async function fiveTimes(ask: () => Response | Promise<Response>) {
  for (let i = 0; i < 5; i++) {
    const response = await ask();
    expect(response.status, await response.clone().text()).toBe(202);
    vi.setSystemTime(Date.now() + 31_000);
  }
}

describe("Code limits per purpose (B411)", () => {
  it("Given a stranger asked for 5 password resets and 5 sign up codes for Dani's email in the last hour, when Dani asks for an account deletion code, then she gets 202 and the code goes to her login email", async () => {
    const { askReset, askSignUpCode, askCode, email } = setup({});
    await fiveTimes(() => askReset());
    await fiveTimes(() => askSignUpCode());
    const sentBefore = email.sent.length;

    const response = await askCode("dani");

    expect(response.status, await response.clone().text()).toBe(202);
    const sent = email.sent.slice(sentBefore);
    expect(sent.map((m) => m.to)).toEqual([DANI_EMAIL]);
    expect(sent[0]?.text).toMatch(/code to delete your account is \d{6}\b/);
  });

  it("Given Dani asked for 5 account deletion codes in the last hour, when she asks for a 6th, then she gets 429 rate_limited and no email goes out", async () => {
    const { askCode, email } = setup({});
    await fiveTimes(() => askCode("dani"));

    const response = await askCode("dani");

    expect(response.status).toBe(429);
    expect((await errorOf(response)).code).toBe("rate_limited");
    expect(email.sent).toHaveLength(5);
  });

  it("Given Dani asked for 5 account deletion codes in the last hour, when she asks for a password reset, then she gets 202 and the reset code goes out", async () => {
    const { askCode, askReset, email } = setup({});
    await fiveTimes(() => askCode("dani"));

    const response = await askReset();

    expect(response.status, await response.clone().text()).toBe(202);
    expect(email.sent).toHaveLength(6);
    expect(email.sent.at(-1)?.to).toBe(DANI_EMAIL);
    expect(email.sent.at(-1)?.text).toMatch(/code to reset your password is \d{6}\b/);
  });

  it("Given a password reset for Dani's email less than 30 seconds ago, when Dani asks for an account deletion code, then she gets 202 and the code goes out", async () => {
    const { askCode, askReset, email } = setup({});
    expect((await askReset()).status).toBe(202);
    vi.setSystemTime(NOW + 10_000);

    const response = await askCode("dani");

    expect(response.status, await response.clone().text()).toBe(202);
    expect(email.sent).toHaveLength(2);
    expect(email.sent.at(-1)?.text).toMatch(/code to delete your account is \d{6}\b/);
  });

  it("Given Dani asked for an account deletion code less than 30 seconds ago, when she asks for a password reset, then she gets 202 and the reset code goes out", async () => {
    const { askCode, askReset, email } = setup({});
    expect((await askCode("dani")).status).toBe(202);
    vi.setSystemTime(NOW + 10_000);

    const response = await askReset();

    expect(response.status, await response.clone().text()).toBe(202);
    expect(email.sent).toHaveLength(2);
    expect(email.sent.at(-1)?.text).toMatch(/code to reset your password is \d{6}\b/);
  });

  it("Given 50 code requests of different purposes today (UTC), when Dani asks for an account deletion code, then she gets 429 rate_limited and no email goes out", async () => {
    const { seedCode, askCode, email } = setup({});
    const purposes = ["sign_up", "password_reset", "email_change"] as const;
    for (let i = 0; i < 50; i++) {
      const purpose = purposes[i % purposes.length] ?? "sign_up";
      // Hours ago and all to other addresses: only the day cap can refuse.
      seedCode(
        { purpose, code: "123456", address: `other${i}@example.com` },
        Date.parse("2026-12-22T00:00:05.000Z"),
      );
    }

    const response = await askCode("dani");

    expect(response.status).toBe(429);
    expect((await errorOf(response)).code).toBe("rate_limited");
    expect(email.sent).toEqual([]);
  });

  it("Given Dani has a live account deletion code, when a stranger asks for a password reset for her email, then her deletion code still deletes her account", async () => {
    const { codeFor, askReset, remove, deletedIds } = setup({ delete: deleted() });
    const code = await codeFor("dani");
    vi.setSystemTime(NOW + MINUTE);
    expect((await askReset()).status).toBe(202);

    const response = await remove("dani", code);

    expect(response.status, await response.clone().text()).toBe(200);
    expect([...deletedIds]).toEqual([DANI]);
  });

  it("Given 5 wrong tries on Dani's password reset code, when she deletes her account with her right deletion code, then she gets 200", async () => {
    const { askReset, codeFor, post, remove, codes, email } = setup({ delete: deleted() });
    expect((await askReset()).status).toBe(202);
    const resetCode = email.sent.at(-1)?.text.match(/\b(\d{6})\b/)?.[1] ?? "no code sent";
    vi.setSystemTime(NOW + MINUTE);
    const code = await codeFor("dani");
    for (let i = 0; i < 5; i++) {
      await post("/auth/password-resets/confirm", null, {
        name: DANI_EMAIL,
        code: notThe(resetCode),
        password: "red-truck-locks-77",
      });
    }
    const triesOnReset = codes.codes.find((row) => row.purpose === "password_reset")?.wrongTries;

    const response = await remove("dani", code);

    expect(triesOnReset).toBe(5);
    expect(response.status, await response.clone().text()).toBe(200);
  });

  it("Given Dani asked for 5 account deletion codes, the last one just now, when a stranger asks for a sign up code and a reset for her email, then both answers are 202, the same as for an email with no account", async () => {
    const { askCode, askSignUpCode, askReset } = setup({});
    await fiveTimes(() => askCode("dani"));
    // Back to 1 second after the 5th code.
    vi.setSystemTime(Date.now() - 30_000);

    const forDani = [await askSignUpCode(), await askReset()];
    const forNobody = [
      await askSignUpCode("nobody@example.com"),
      await askReset("nobody@example.com"),
    ];

    expect(forDani.map((r) => r.status)).toEqual([202, 202]);
    expect(forNobody.map((r) => r.status)).toEqual([202, 202]);
    expect(await Promise.all(forDani.map((r) => r.json()))).toEqual(
      await Promise.all(forNobody.map((r) => r.json())),
    );
  });
});

describe("POST /v1/me/delete with the code", () => {
  it.each([
    ["no code", {}],
    ["5 digits", { code: "12345" }],
    ["7 digits", { code: "1234567" }],
    ["letters", { code: "abcdef" }],
  ])(
    "Given Dani sends no code or one that is not 6 digits, when she deletes her account, then she gets 400 and nothing changes (%s)",
    async (_what, body) => {
      const { codeFor, post, codes, db } = setup({ delete: deleted() });
      await codeFor("dani");
      const before = structuredClone(codes.codes);

      const response = await post("/v1/me/delete", "dani", body);

      expect(response.status).toBe(400);
      expect(codes.codes).toEqual(before);
      expect(db.calls).toEqual([]);
    },
  );

  it("Given Dani never asked for a code, when she deletes her account with any 6 digits, then she gets 422 code_invalid and nothing changes", async () => {
    const { remove, codes, deletedIds } = setup({ delete: deleted() });

    const response = await remove("dani", "123456");

    await expectCodeInvalid(response, deletedIds);
    expect(codes.codes).toEqual([]);
  });

  it("Given 5 wrong tries on Dani's code, when she sends the right one, then she gets 422 code_invalid", async () => {
    const { codeFor, remove, deletedIds } = setup({ delete: deleted() });
    const code = await codeFor("dani");
    for (let i = 0; i < 5; i++) await remove("dani", notThe(code));

    const response = await remove("dani", code);

    await expectCodeInvalid(response, deletedIds);
  });

  it("Given Dani's code is 10 minutes old, when she deletes her account with it, then she gets 422 code_invalid", async () => {
    const { codeFor, remove, deletedIds } = setup({ delete: deleted() });
    const code = await codeFor("dani");
    vi.setSystemTime(NOW + 10 * MINUTE);

    const response = await remove("dani", code);

    await expectCodeInvalid(response, deletedIds);
  });

  it("Given Dani asked for a second code, when she deletes her account with the first one, then she gets 422 code_invalid", async () => {
    const { codeFor, remove, codes, deletedIds } = setup({ delete: deleted() });
    const first = await codeFor("dani");
    vi.setSystemTime(NOW + MINUTE);
    await codeFor("dani");
    // Two random codes may be equal: the second row gets another one, surely not the first.
    const second = codes.codes.at(-1);
    if (second) second.codeHmac = hmac("code", notThe(first));

    const response = await remove("dani", first);

    await expectCodeInvalid(response, deletedIds);
  });

  it("Given Dani's code row is marked used, when she deletes her account with it, then she gets 422 code_invalid", async () => {
    const { codeFor, remove, codes, deletedIds } = setup({ delete: deleted() });
    const code = await codeFor("dani");
    for (const row of codes.codes) row.usedAt = new Date(NOW);

    const response = await remove("dani", code);

    await expectCodeInvalid(response, deletedIds);
  });

  it("Given Dani has a password reset code and an email change code, when she deletes her account with either, then she gets 422 code_invalid", async () => {
    const { seedCode, remove, deletedIds } = setup({ delete: deleted() });
    seedCode({ purpose: "password_reset", code: "123456" });
    seedCode({ purpose: "email_change", userId: DANI, code: "654321" });

    const withReset = await remove("dani", "123456");
    const withEmailChange = await remove("dani", "654321");

    await expectCodeInvalid(withReset, deletedIds);
    await expectCodeInvalid(withEmailChange, deletedIds);
  });

  it("Given Dani got an account deletion code, when it is used to reset her password, then it is refused as code_invalid", async () => {
    const { codeFor, post, logins, deletedIds } = setup({ delete: deleted() });
    const code = await codeFor("dani");

    const response = await post("/auth/password-resets/confirm", null, {
      name: DANI_EMAIL,
      code,
      password: "red-truck-locks-77",
    });

    await expectCodeInvalid(response, deletedIds);
    expect(logins.logins.find((row) => row.userId === DANI)?.passwordHash).toBeNull();
  });

  it("Given Dani got a code and then changed her login email, when she deletes her account with it, then she gets 422 code_invalid", async () => {
    const { codeFor, remove, logins, deletedIds } = setup({ delete: deleted() });
    const code = await codeFor("dani");
    await logins.changeEmail(DANI, "dani@new.example.com", null);

    const response = await remove("dani", code);

    await expectCodeInvalid(response, deletedIds);
  });

  it("Given 20 verify calls from this IP in 15 minutes, when Dani deletes her account with the right code, then she gets 429 rate_limited and nothing changes", async () => {
    const { codeFor, post, remove, codes, db } = setup({ delete: deleted() });
    const code = await codeFor("dani");
    // Any confirm counts: these are resets of a name nobody has.
    for (let i = 0; i < 20; i++) {
      await post("/auth/password-resets/confirm", null, {
        name: "nobody@example.com",
        code: "123456",
        password: "red-truck-locks-77",
      });
    }
    const before = structuredClone(codes.codes);

    const response = await remove("dani", code);

    expect(response.status).toBe(429);
    expect((await errorOf(response)).code).toBe("rate_limited");
    expect(codes.codes).toEqual(before);
    expect(db.calls).toEqual([]);
  });

  it("Given a person with no login email, when they delete their account with any code, then they get 409 no_login_email and nothing changes", async () => {
    const { remove, deletedIds } = setup({ delete: deleted() });

    const response = await remove("pia", "123456");

    expect(response.status).toBe(409);
    expect((await errorOf(response)).code).toBe("no_login_email");
    expect([...deletedIds]).toEqual([]);
  });

  it("Given both routes, when they answer, then the answer is no-store and no log line holds the email or the code", async () => {
    const { askCode, remove, email, lines } = setup({ delete: deleted() });

    const asked = await askCode("dani");
    const code = email.sent[0]?.text.match(/\b(\d{6})\b/)?.[1] ?? "no code sent";
    const refused = await remove("dani", notThe(code));
    const done = await remove("dani", code);

    expect([asked.status, refused.status, done.status]).toEqual([202, 422, 200]);
    expect([asked, refused, done].map((r) => r.headers.get("cache-control"))).toEqual([
      "no-store",
      "no-store",
      "no-store",
    ]);
    const logged = JSON.stringify(lines);
    expect(lines.length).toBeGreaterThan(0);
    expect(logged).not.toContain(DANI_EMAIL);
    expect(logged).not.toMatch(new RegExp(`\\b(${code}|${notThe(code)})\\b`));
  });
});
