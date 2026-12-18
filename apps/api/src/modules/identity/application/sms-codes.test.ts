import { describe, expect, it } from "vitest";
import type { LogFields, Logger } from "../../../platform/logger";
import { createFakeErrorReporter } from "../../../platform/monitoring";
import { VendorCallInTransaction } from "../../../platform/outside-transaction";
import type { LimitsHmac, NewSmsCode, SmsCodeRow, SmsCodeStore } from "./ports";
import { sendSmsCode, verifySmsCode } from "./sms-codes";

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
    recordLogin: async () => undefined,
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

describe("sendSmsCode when the SMS provider throws (B151)", () => {
  const PHONE = "+15551234567";
  const CODE = "123456";
  const VENDOR = `provider refused ${PHONE}: account suspended`;

  function sendWithFailingSms(thrown: Error = new Error(VENDOR)) {
    const lines: { level: string; message: string; fields: LogFields | undefined }[] = [];
    const at =
      (level: string) =>
      (message: string, fields?: LogFields): void => {
        lines.push({ level, message, fields });
      };
    const logger: Logger = {
      debug: at("debug"),
      info: at("info"),
      warn: at("warn"),
      error: at("error"),
      fatal: at("fatal"),
      child: () => logger,
    };
    const errorReporter = createFakeErrorReporter();
    const codes: NewSmsCode[] = [];
    const store: SmsCodeStore = {
      ...storeWith(null),
      send: (work) =>
        work({
          deleteOld: async () => undefined,
          counts: async () => ({ byIp: 0, byPhone: 0, today: 0, lastToPhoneAt: null }),
          add: async (code) => {
            codes.push(code);
          },
        }),
    };
    const send = sendSmsCode({
      store,
      sms: {
        send: async () => {
          throw thrown;
        },
      },
      sessions: {
        ensurePhoneUser: async () => "user-1",
        mint: async () => ({ accessToken: "a", refreshToken: "r", expiresAt: "x" }),
      },
      hmac: countingHmac().hmac,
      newCode: () => CODE,
      logger,
      errorReporter,
    });
    return { send, lines, errorReporter, codes };
  }

  it("given an SMS provider that throws, when a code is asked for, then sms_unavailable is answered and the code stays stored", async () => {
    const { send, codes } = sendWithFailingSms();

    const result = await send(PHONE, "1.2.3.4");

    expect(result).toEqual({ ok: false, error: "sms_unavailable" });
    expect(codes).toHaveLength(1);
  });

  it("given the SMS port refused with VendorCallInTransaction (a code bug, B175), when a code is asked for, then that error is thrown, not hidden as sms_unavailable", async () => {
    const refused = new VendorCallInTransaction("sms", "send");
    const { send, lines, errorReporter } = sendWithFailingSms(refused);

    await expect(send(PHONE, "1.2.3.4")).rejects.toBe(refused);
    expect(lines).toEqual([]);
    expect(errorReporter.captured).toEqual([]);
  });

  it("given an SMS provider that throws an error holding the phone, when a code is asked for, then one error log sms_send_failed and one error report go out, and no log line or report holds the phone, the code or the vendor message", async () => {
    const { send, lines, errorReporter } = sendWithFailingSms();

    const result = await send(PHONE, "1.2.3.4");

    expect(result).toEqual({ ok: false, error: "sms_unavailable" });
    const errors = lines.filter((line) => line.level === "error");
    expect(errors).toEqual([
      { level: "error", message: "sms_send_failed", fields: { code: "sms_unavailable" } },
    ]);
    expect(errorReporter.captured).toHaveLength(1);
    const reported = errorReporter.captured[0]?.error as Error | undefined;
    expect(reported).toBeInstanceOf(Error);
    expect(reported?.message).toBe("sms_send_failed");
    expect(reported?.cause).toBeUndefined();
    const written = `${JSON.stringify(lines)} ${JSON.stringify(errorReporter.captured)} ${String(reported)}`;
    for (const secret of [PHONE, PHONE.slice(1), CODE, "account suspended"]) {
      expect(written).not.toContain(secret);
    }
  });

  it("given a request scope, when the SMS provider throws, then the error line goes to the request logger with the route and the report carries the request id and route", async () => {
    const { send, lines, errorReporter } = sendWithFailingSms();
    const scoped: typeof lines = [];
    const requestLogger: Logger = {
      ...silent,
      error: (message, fields) => {
        scoped.push({ level: "error", message, fields });
      },
    };

    await send(PHONE, "1.2.3.4", {
      logger: requestLogger,
      requestId: "req-1",
      route: "/auth/sms-codes",
    });

    expect(lines.filter((line) => line.level === "error")).toHaveLength(0);
    expect(scoped).toEqual([
      {
        level: "error",
        message: "sms_send_failed",
        fields: { code: "sms_unavailable", route: "/auth/sms-codes" },
      },
    ]);
    expect(errorReporter.captured[0]?.context).toEqual({
      alert: "sms_send_failed",
      requestId: "req-1",
      route: "/auth/sms-codes",
    });
  });
});
