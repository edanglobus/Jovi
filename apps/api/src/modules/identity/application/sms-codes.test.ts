import { describe, expect, it } from "vitest";
import type { Logger } from "../../../platform/logger";
import { createFakeErrorReporter } from "../../../platform/monitoring";
import type { LimitsHmac, SmsCodeRow, SmsCodeStore } from "./ports";
import { verifySmsCode } from "./sms-codes";

const silent: Logger = {
  debug: () => undefined,
  info: () => undefined,
  warn: () => undefined,
  error: () => undefined,
  fatal: () => undefined,
  child: () => silent,
};

/** HMAC stand-in that counts constant-time compares. */
function countingHmac() {
  const compares: [string, string][] = [];
  const hmac = Object.assign((kind: string, value: string) => `${kind}:${value}`, {
    same: (a: string, b: string) => {
      compares.push([a, b]);
      return a === b;
    },
  }) as LimitsHmac;
  return { hmac, compares };
}

/** A store whose phone has this newest code row (or none). */
function storeWith(row: SmsCodeRow | null): SmsCodeStore {
  return {
    send: async () => {
      throw new Error("not used");
    },
    verify: (_phoneHmac, work) =>
      work({
        newest: async () => row,
        addWrongTry: async () => undefined,
        markUsed: async () => undefined,
      }),
    release: async () => undefined,
    tryVerifyCall: async () => true,
  };
}

const verifyWith = (row: SmsCodeRow | null) => {
  const { hmac, compares } = countingHmac();
  const verify = verifySmsCode({
    store: storeWith(row),
    sms: { send: async () => undefined },
    sessions: {
      ensurePhoneUser: async () => "user-1",
      mint: async () => ({ accessToken: "a", refreshToken: "r", expiresAt: "x" }),
    },
    hmac,
    newCode: () => "123456",
    logger: silent,
    errorReporter: createFakeErrorReporter(),
  });
  return { verify, compares };
};

describe("verifySmsCode timing (B42)", () => {
  it("given a phone with no live code, when a code is posted, then the code is still compared once in constant time, like a wrong code", async () => {
    const noCode = verifyWith(null);
    const wrongCode = verifyWith({
      id: "code-1",
      phoneHmac: "phone:+15551234567",
      ipHmac: "ip:1.2.3.4",
      codeHmac: "code:654321",
      wrongTries: 0,
      createdAt: new Date(),
      expiresAt: new Date(Date.now() + 60_000),
      usedAt: null,
      replacedAt: null,
    });

    const answers = [
      await noCode.verify("+15551234567", "123456", "1.2.3.4"),
      await wrongCode.verify("+15551234567", "123456", "1.2.3.4"),
    ];

    expect(answers.map((answer) => answer.ok)).toEqual([false, false]);
    expect(noCode.compares).toHaveLength(1);
    expect(wrongCode.compares).toHaveLength(1);
  });
});
