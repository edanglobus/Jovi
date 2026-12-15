import { describe, expect, it } from "vitest";
import type { LogFields, Logger } from "../../../platform/logger";
import { createFakeErrorReporter } from "../../../platform/monitoring";
import { createMemorySmsCodeStore } from "../index";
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

  function sendWithFailingSms() {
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
          throw new Error(VENDOR);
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

// B150 (SMS login hardening): the no-live-code path does the same database work as a wrong code.
// Spec: agent-os/specs/2026-12-15-1626-sms-login-hardening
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
      hmac: countingHmac().hmac,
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
