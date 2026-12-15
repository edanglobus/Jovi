// verifySmsCode against the in-memory store: what each path does to the stored rows (B150).
// Spec: agent-os/specs/2026-12-15-1626-sms-login-hardening
import { describe, expect, it } from "vitest";
import type { Logger } from "../../../../platform/logger";
import { createFakeErrorReporter } from "../../../../platform/monitoring";
import type { LimitsHmac, SmsCodeRow, SmsCodeStore } from "../../application/ports";
import { type SmsCodeDeps, verifySmsCode } from "../../application/sms-codes";
import { createMemorySmsCodeStore } from "./sms-codes.memory";

const silent: Logger = {
  debug: () => undefined,
  info: () => undefined,
  warn: () => undefined,
  error: () => undefined,
  fatal: () => undefined,
  child: () => silent,
};

const hmac = Object.assign((kind: string, value: string) => `${kind}:${value}`, {
  same: (a: string, b: string) => a === b,
}) as LimitsHmac;

describe("verifySmsCode: same database work with no live code (B150)", () => {
  const PHONE = "+15551234567";
  const NO_CODE_ID = "00000000-0000-0000-0000-000000000000";
  const CODE_ID = "0193b6a0-7c00-7000-8000-000000150a01";

  const liveRow = (change: Partial<SmsCodeRow> = {}): SmsCodeRow => ({
    id: CODE_ID,
    phoneHmac: `phone:${PHONE}`,
    ipHmac: "ip:1.2.3.4",
    codeHmac: "code:654321",
    wrongTries: 0,
    createdAt: new Date(Date.now() - 60_000),
    expiresAt: new Date(Date.now() + 60_000),
    usedAt: null,
    replacedAt: null,
    ...change,
  });

  /** The in-memory store holding these rows, keeping the id of every addWrongTry call. */
  function spyStore(rows: SmsCodeRow[]) {
    const store = createMemorySmsCodeStore();
    store.codes.push(...rows.map((row) => ({ ...row })));
    const wrongTries: string[] = [];
    const spied: SmsCodeStore = {
      ...store,
      verify: (phoneHmac, work) =>
        store.verify(phoneHmac, (tx) =>
          work({
            ...tx,
            addWrongTry: async (id) => {
              wrongTries.push(id);
              await tx.addWrongTry(id);
            },
          }),
        ),
    };
    const verify = verifySmsCode({
      store: spied,
      sms: { send: async () => undefined },
      sessions: {
        ensurePhoneUser: async () => "user-1",
        mint: async () => ({ accessToken: "a", refreshToken: "r", expiresAt: "x" }),
      },
      hmac: hmac,
      newCode: () => "123456",
      logger: silent,
      errorReporter: createFakeErrorReporter(),
    });
    return { verify, wrongTries, codes: store.codes };
  }

  it("given a phone with no code, when a code is posted, then addWrongTry runs once, like a wrong code, and no row changes", async () => {
    const other = liveRow({ phoneHmac: "phone:+15557654321" });
    const { verify, wrongTries, codes } = spyStore([other]);

    const answer = await verify(PHONE, "123456", "1.2.3.4");

    expect(answer).toEqual({ ok: false, error: "code_invalid" });
    expect(wrongTries).toEqual([NO_CODE_ID]);
    expect(codes).toEqual([other]);
  });

  it.each([
    ["used", { usedAt: new Date(Date.now() - 1_000) }],
    ["replaced", { replacedAt: new Date(Date.now() - 1_000) }],
    ["expired", { expiresAt: new Date(Date.now() - 1_000) }],
    ["out of tries", { wrongTries: 5 }],
  ] as const)(
    "given a phone whose newest code is %s, when a code is posted, then addWrongTry runs once with the no-code id and that row's tries are unchanged",
    async (_case, change) => {
      const row = liveRow(change);
      const { verify, wrongTries, codes } = spyStore([row]);

      const answer = await verify(PHONE, "654321", "1.2.3.4");

      expect(answer).toEqual({ ok: false, error: "code_invalid" });
      expect(wrongTries).toEqual([NO_CODE_ID]);
      expect(codes[0]?.wrongTries).toBe(row.wrongTries);
    },
  );

  it("given a wrong code, when it is posted, then addWrongTry runs once on the code's row (unchanged)", async () => {
    const { verify, wrongTries, codes } = spyStore([liveRow()]);

    const answer = await verify(PHONE, "123456", "1.2.3.4");

    expect(answer).toEqual({ ok: false, error: "code_invalid" });
    expect(wrongTries).toEqual([CODE_ID]);
    expect(codes[0]?.wrongTries).toBe(1);
  });
});

// B150: only mint can say the session may exist; a mark from the user lookup is ignored.
describe("verifySmsCode: the may-exist mark comes from mint only (B150)", () => {
  const PHONE = "+15551234567";
  const row: SmsCodeRow = {
    id: "0193b6a0-7c00-7000-8000-000000150a02",
    phoneHmac: `phone:${PHONE}`,
    ipHmac: "ip:1.2.3.4",
    codeHmac: "code:654321",
    wrongTries: 0,
    createdAt: new Date(Date.now() - 60_000),
    expiresAt: new Date(Date.now() + 60_000),
    usedAt: null,
    replacedAt: null,
  };
  const marked = () => Object.assign(new Error("down"), { sessionMayExist: true as const });

  function verifyWithSessions(sessions: SmsCodeDeps["sessions"]) {
    const store = createMemorySmsCodeStore();
    store.codes.push({ ...row });
    const verify = verifySmsCode({
      store,
      sms: { send: async () => undefined },
      sessions,
      hmac: hmac,
      newCode: () => "123456",
      logger: silent,
      errorReporter: createFakeErrorReporter(),
    });
    return { verify, codes: store.codes };
  }

  it("given ensurePhoneUser throws an error marked sessionMayExist, when the right code is posted, then the code is released", async () => {
    const { verify, codes } = verifyWithSessions({
      ensurePhoneUser: async () => {
        throw marked();
      },
      mint: async () => ({ accessToken: "a", refreshToken: "r", expiresAt: "x" }),
    });

    await expect(verify(PHONE, "654321", "1.2.3.4")).rejects.toMatchObject({
      sessionMayExist: false,
    });
    expect(codes[0]?.usedAt).toBeNull();
  });

  it("given mint throws an error marked sessionMayExist, when the right code is posted, then the code stays spent", async () => {
    const { verify, codes } = verifyWithSessions({
      ensurePhoneUser: async () => "user-1",
      mint: async () => {
        throw marked();
      },
    });

    await expect(verify(PHONE, "654321", "1.2.3.4")).rejects.toMatchObject({
      sessionMayExist: true,
    });
    expect(codes[0]?.usedAt).not.toBeNull();
  });
});
