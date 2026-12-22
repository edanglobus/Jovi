// B42 acceptance: SMS code login with limits and real client IP.
// Spec: agent-os/specs/2026-12-14-2030-sms-code-limits
import { createHmac } from "node:crypto";
import { type ApiError, MAX_BODY_BYTES, PRODUCT_NAME } from "@jovi/shared";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { createApp } from "../../../../app";
import { createFakeSessionMinter, type SessionMinter } from "../../../../integrations/auth-session";
import { createFakeSmsProvider, type SmsProvider } from "../../../../integrations/sms";
import { createFakeDb } from "../../../../platform/db";
import type { LogFields, Logger } from "../../../../platform/logger";
import { createFakeErrorReporter } from "../../../../platform/monitoring";
import { createMemorySmsCodeStore } from "../../index";

const SECRET = "test-limits-hmac-secret-0123456789abcdef";
const NOW = Date.parse("2026-12-14T15:00:00Z");
const PHONE = "+15551234567";
const OTHER_PHONE = "+15557654321";
const IP = "1.2.3.4";
const OTHER_IP = "5.6.7.8";
const MINUTE = 60_000;
const HOUR = 60 * MINUTE;
const DAY = 24 * HOUR;
const TEXT = new RegExp(`^Your ${PRODUCT_NAME} code is (\\d{6})\\. It expires in 10 minutes\\.$`);

/** One more phone per number, all valid US numbers. */
const phoneNo = (n: number) => `+1555300${String(n).padStart(4, "0")}`;

function captureLogger() {
  const lines: { level: string; message: string; fields: LogFields | undefined }[] = [];
  /** A child keeps its bound fields (like requestId) on every line, as the real logger does. */
  const make = (bound: LogFields): Logger => {
    const at =
      (level: string) =>
      (message: string, fields?: LogFields): void => {
        lines.push({ level, message, fields: { ...bound, ...fields } });
      };
    return {
      debug: at("debug"),
      info: at("info"),
      warn: at("warn"),
      error: at("error"),
      fatal: at("fatal"),
      child: (fields) => make({ ...bound, ...fields }),
    };
  };
  return { logger: make({}), lines };
}

function setup(
  options: {
    minter?: SessionMinter;
    users?: { id: string; phone: string; email: string }[];
    db?: ReturnType<typeof createFakeDb>;
    memory?: boolean;
    sms?: SmsProvider;
  } = {},
) {
  const { logger, lines } = captureLogger();
  const errorReporter = createFakeErrorReporter();
  const sms = createFakeSmsProvider();
  const fakeMinter = createFakeSessionMinter({ logger, users: options.users ?? [] });
  const store = createMemorySmsCodeStore();
  const db = options.db ?? createFakeDb(() => []);
  const app = createApp({
    logger,
    errorReporter,
    verifyToken: async () => {
      throw new Error("no sign-in on /auth routes");
    },
    db,
    sms: options.sms ?? sms,
    sessionMinter: options.minter ?? fakeMinter,
    ...(options.memory === false ? {} : { smsCodes: store }),
    trustedProxyCount: 1,
    limitsHmacSecret: SECRET,
  });
  const post = (path: string, body: unknown, ip: string | null = IP) =>
    app.request(path, {
      method: "POST",
      headers: {
        "content-type": "application/json",
        ...(ip === null ? {} : { "x-forwarded-for": ip }),
      },
      body: typeof body === "string" ? body : JSON.stringify(body),
    });
  const send = (phone = PHONE, ip: string | null = IP) => post("/auth/sms-codes", { phone }, ip);
  const verify = (code: string, phone = PHONE, ip: string | null = IP) =>
    post("/auth/sms-codes/verify", { phone, code }, ip);
  /** The code in the newest text to this phone. */
  const lastCode = (phone = PHONE) => {
    const text = sms.sent.filter((m) => m.to === phone).at(-1)?.body ?? "";
    return text.match(TEXT)?.[1] ?? "no code sent";
  };
  /** Rows written straight into the store, as if sent earlier by other callers. */
  const seed = (count: number, at: number) => {
    for (let i = 0; i < count; i++) {
      store.codes.push({
        id: `seed-${store.codes.length}`,
        phoneHmac: `seed-phone-${store.codes.length}`,
        ipHmac: `seed-ip-${store.codes.length}`,
        codeHmac: `seed-code-${store.codes.length}`,
        wrongTries: 0,
        createdAt: new Date(at),
        expiresAt: new Date(at + 10 * MINUTE),
        usedAt: null,
        replacedAt: null,
      });
    }
  };
  return {
    app,
    post,
    send,
    verify,
    lastCode,
    seed,
    sms,
    store,
    db,
    lines,
    errorReporter,
    minter: fakeMinter,
  };
}

const errorOf = async (response: Response) => ((await response.json()) as ApiError).error;
const wrong = (code: string) => (code === "000000" ? "111111" : "000000");
const at = (ms: number) => vi.setSystemTime(ms);
/** The phone's newest code row (the one a verify checks). */
const newestRow = (store: ReturnType<typeof createMemorySmsCodeStore>) => store.codes.at(-1);

beforeEach(() => {
  vi.useFakeTimers({ toFake: ["Date"] });
  at(NOW);
});

afterEach(() => {
  vi.useRealTimers();
});

describe("POST /auth/sms-codes: contract", () => {
  it("given a body over 256 KiB, when it is posted to /auth/sms-codes, then 413 body_too_large and no code is made", async () => {
    const { post, sms, store } = setup();
    const body = JSON.stringify({ phone: PHONE, pad: "x".repeat(MAX_BODY_BYTES) });

    const response = await post("/auth/sms-codes", body);

    expect(response.status).toBe(413);
    expect((await errorOf(response)).code).toBe("body_too_large");
    expect(sms.sent).toEqual([]);
    expect(store.codes).toEqual([]);
  });
});

describe("POST /auth/sms-codes: send a code", () => {
  it("given a valid US phone, when a code is asked for, then 202 with resendAfterSeconds 30 and expiresInSeconds 600, and the fake SMS got one text with a 6-digit code to the E.164 phone", async () => {
    const { send, sms } = setup();

    const response = await send("(555) 123-4567");

    expect(response.status).toBe(202);
    expect(await response.json()).toEqual({ resendAfterSeconds: 30, expiresInSeconds: 600 });
    expect(sms.sent).toHaveLength(1);
    expect(sms.sent[0]?.to).toBe(PHONE);
    expect(sms.sent[0]?.body).toMatch(TEXT);
  });

  it("given a phone with an account and one without, when a code is asked for each, then both answers are the same and no account lookup runs", async () => {
    const { send, db, minter } = setup({
      users: [
        { id: "0193b6a0-7c00-7000-8000-0000000042a1", phone: PHONE, email: "a@login.invalid" },
      ],
    });

    const withAccount = await send(PHONE);
    const without = await send(OTHER_PHONE);

    expect(withAccount.status).toBe(without.status);
    expect(await withAccount.json()).toEqual(await without.json());
    expect(withAccount.status).toBe(202);
    expect(minter.minted).toEqual([]);
    expect(minter.users).toHaveLength(1);
    expect(db.calls.filter((call) => /user_id_by_phone|identity\.users/.test(call.text))).toEqual(
      [],
    );
  });

  it("given a bad phone, when a code is asked for, then 400 validation_failed and nothing is sent or stored", async () => {
    const { send, sms, store } = setup();

    const response = await send("12");

    expect(response.status).toBe(400);
    expect((await errorOf(response)).code).toBe("validation_failed");
    expect(sms.sent).toEqual([]);
    expect(store.codes).toEqual([]);
  });

  it("given a code sent 29 s ago, when another is asked for the same phone, then 429 resend_too_soon and nothing is sent; at 30 s it works", async () => {
    const { send, sms } = setup();
    await send();

    at(NOW + 29_000);
    const tooSoon = await send();
    at(NOW + 30_000);
    const onTime = await send();

    expect(tooSoon.status).toBe(429);
    expect((await errorOf(tooSoon)).code).toBe("resend_too_soon");
    expect(onTime.status).toBe(202);
    expect(sms.sent).toHaveLength(2);
  });

  it("given a second code for a phone, when the first code is then tried, then 422 code_invalid (only the newest code works)", async () => {
    const { send, verify, lastCode } = setup();
    await send();
    const first = lastCode();
    at(NOW + 30_000);
    await send();

    const response = await verify(first);

    expect(lastCode()).not.toBe(first);
    expect(response.status).toBe(422);
    expect((await errorOf(response)).code).toBe("code_invalid");
  });

  it("given a stored code, when the table is read, then it holds only HMACs of the phone, IP and code, never the raw values", async () => {
    const { send, store, lastCode } = setup();
    await send();
    const code = lastCode();

    const rows = JSON.stringify(store.codes);

    const row = store.codes[0];
    expect(store.codes).toHaveLength(1);
    for (const value of [row?.phoneHmac, row?.ipHmac, row?.codeHmac]) {
      expect(value).toMatch(/^[0-9a-f]{64}$/);
    }
    for (const raw of [PHONE, PHONE.slice(1), "5551234567", IP, code]) {
      expect(rows).not.toContain(raw);
    }
  });
});

describe("POST /auth/sms-codes: limits", () => {
  it("given 5 codes sent to one phone in the last hour, when a 6th is asked for, then 429 rate_limited and nothing is sent; after the hour it works", async () => {
    const { send, sms } = setup();
    for (let i = 0; i < 5; i++) {
      at(NOW + i * 31_000);
      expect((await send(PHONE, `9.9.9.${i}`)).status).toBe(202);
    }

    at(NOW + 5 * 31_000);
    const sixth = await send(PHONE, "9.9.9.50");
    at(NOW + HOUR + 1_000);
    const later = await send(PHONE, "9.9.9.51");

    expect(sixth.status).toBe(429);
    expect((await errorOf(sixth)).code).toBe("rate_limited");
    expect(later.status).toBe(202);
    expect(sms.sent).toHaveLength(6);
  });

  it("given a code sent before the hourly cap was hit, when a 6th send is refused, then the earlier code still works", async () => {
    const { send, verify, lastCode } = setup();
    for (let i = 0; i < 5; i++) {
      at(NOW + i * 31_000);
      expect((await send(PHONE, `9.9.9.${i}`)).status).toBe(202);
    }
    const code = lastCode();

    at(NOW + 5 * 31_000);
    const sixth = await send(PHONE, "9.9.9.50");
    const response = await verify(code);

    expect(sixth.status).toBe(429);
    expect(response.status).toBe(200);
  });

  it("given 20 codes sent from one address in the last hour, when one more is asked for any phone from it, then 429 rate_limited; from another address it works", async () => {
    const { send, sms } = setup();
    for (let i = 0; i < 20; i++) expect((await send(phoneNo(i), IP)).status).toBe(202);

    const fromSame = await send(phoneNo(20), IP);
    const fromOther = await send(phoneNo(20), OTHER_IP);

    expect(fromSame.status).toBe(429);
    expect((await errorOf(fromSame)).code).toBe("rate_limited");
    expect(fromOther.status).toBe(202);
    expect(sms.sent).toHaveLength(21);
  });

  it("given a refused address, when a code is asked for a phone from it, then that phone's hourly sends are not spent", async () => {
    const { send, store } = setup();
    for (let i = 0; i < 20; i++) await send(phoneNo(i), IP);
    for (let i = 0; i < 5; i++) {
      at(NOW + i * 31_000);
      expect((await send(PHONE, IP)).status).toBe(429);
    }
    const storedBefore = store.codes.length;

    const statuses: number[] = [];
    for (let i = 0; i < 5; i++) {
      at(NOW + (5 + i) * 31_000);
      statuses.push((await send(PHONE, `9.9.8.${i}`)).status);
    }

    expect(storedBefore).toBe(20);
    expect(statuses).toEqual([202, 202, 202, 202, 202]);
  });

  it("given 500 codes sent today (UTC) for all phones, when one more is asked for, then 429 rate_limited; after UTC midnight it works", async () => {
    const { send, seed } = setup();
    seed(500, Date.parse("2026-12-14T00:00:05Z"));

    const today = await send();
    at(Date.parse("2026-12-15T00:00:01Z"));
    const tomorrow = await send();

    expect(today.status).toBe(429);
    expect((await errorOf(today)).code).toBe("rate_limited");
    expect(tomorrow.status).toBe(202);
  });

  it("given 499 codes sent today, when the 500th is sent, then one sms_daily_cap_reached alert goes to the error reporter and an error log; the 501st refusal logs warn and sends no second alert", async () => {
    const { send, seed, lines, errorReporter } = setup();
    seed(499, Date.parse("2026-12-14T01:00:00Z"));

    const fiveHundredth = await send(PHONE);
    const errorsAfter500 = lines.filter((line) => line.level === "error").length;
    const refused = await send(OTHER_PHONE, OTHER_IP);

    const alerts = errorReporter.captured.filter((c) =>
      `${String(c.error)} ${JSON.stringify(c.context)}`.includes("sms_daily_cap_reached"),
    );
    expect(fiveHundredth.status).toBe(202);
    expect(refused.status).toBe(429);
    expect(alerts).toHaveLength(1);
    expect(errorReporter.captured).toHaveLength(1);
    expect(errorsAfter500).toBe(1);
    expect(lines.filter((line) => line.level === "error")).toHaveLength(1);
    expect(
      lines.filter((line) => line.level === "warn" && line.fields?.limit === "sms_daily"),
    ).toHaveLength(1);
  });

  it("given two sends at once that would both pass the last free place of a cap, when they run, then only one is sent", async () => {
    const { send, seed, sms } = setup();
    seed(499, Date.parse("2026-12-14T01:00:00Z"));
    const postgres = createFakeDb(() => []);
    const onPostgres = setup({ db: postgres, memory: false });

    const statuses = (await Promise.all([send(PHONE, IP), send(OTHER_PHONE, OTHER_IP)])).map(
      (r) => r.status,
    );
    await onPostgres.send();

    expect(statuses.sort()).toEqual([202, 429]);
    expect(sms.sent).toHaveLength(1);
    // The Postgres store makes it exact across instances: its first call is a send function,
    // and each one takes the send advisory lock first (sms_codes.sql, migration).
    expect(postgres.calls[0]?.userId).toBe("system");
    expect(postgres.calls[0]?.text).toMatch(/identity\.sms_(delete_old|send_counts|add_code)\(/);
  });

  it("given a refused call, when it is logged, then the log has the limit name and no phone, IP or code", async () => {
    const { send, lines, lastCode } = setup();
    await send();
    const code = lastCode();

    at(NOW + 5_000);
    const refused = await send();

    const logged = JSON.stringify(lines);
    expect(refused.status).toBe(429);
    expect(lines.some((line) => typeof line.fields?.limit === "string")).toBe(true);
    for (const raw of [PHONE, PHONE.slice(1), "5551234567", IP, code]) {
      expect(logged).not.toContain(raw);
    }
  });

  it("given code rows older than 2 days, when a new code is sent, then they are deleted", async () => {
    const { send, seed, store } = setup();
    seed(3, NOW - 2 * DAY - 1_000);
    seed(2, NOW - DAY);
    store.verifyAttempts.push(
      { ipHmac: "old", at: new Date(NOW - 2 * DAY - 1_000) },
      { ipHmac: "recent", at: new Date(NOW - DAY) },
    );

    await send();

    expect(store.codes.filter((row) => row.createdAt.getTime() < NOW - 2 * DAY)).toEqual([]);
    expect(store.codes).toHaveLength(3);
    expect(store.verifyAttempts.map((row) => row.ipHmac)).toEqual(["recent"]);
  });
});

describe("POST /auth/sms-codes: client IP", () => {
  it("given 20 sends with no X-Forwarded-For, when one more comes with none, then 429 rate_limited (unknown is counted, never skipped)", async () => {
    const { send } = setup();
    for (let i = 0; i < 20; i++) expect((await send(phoneNo(i), null)).status).toBe(202);

    const response = await send(phoneNo(20), null);

    expect(response.status).toBe(429);
    expect((await errorOf(response)).code).toBe("rate_limited");
  });

  it("given a caller who puts forged entries before the real one, when they change the forged entries, then they still share one limit", async () => {
    const { send } = setup();
    for (let i = 0; i < 20; i++) {
      expect((await send(phoneNo(i), `6.6.${i}.6, ${IP}`)).status).toBe(202);
    }

    const response = await send(phoneNo(20), `7.7.7.7, ${IP}`);

    expect(response.status).toBe(429);
    expect((await errorOf(response)).code).toBe("rate_limited");
  });

  it("given 20 codes sent from addresses in one IPv6 /64, when one more comes from another address in that /64, then 429 rate_limited; from another /64 it works", async () => {
    const { send } = setup();
    for (let i = 0; i < 20; i++) {
      expect((await send(phoneNo(i), `2001:db8:1:2::${(i + 1).toString(16)}`)).status).toBe(202);
    }

    const sameBlock = await send(phoneNo(20), "2001:db8:1:2:ffff:ffff:ffff:1");
    const otherBlock = await send(phoneNo(21), "2001:db8:1:3::1");

    expect(sameBlock.status).toBe(429);
    expect((await errorOf(sameBlock)).code).toBe("rate_limited");
    expect(otherBlock.status).toBe(202);
  });
});

describe("POST /auth/sms-codes: send fails (B151)", () => {
  const VENDOR = `provider refused ${PHONE}: account suspended`;

  /** Throws while down, then sends through the fake (which keeps the texts). */
  function flakySms() {
    const working = createFakeSmsProvider();
    const state = { down: true };
    const provider: SmsProvider = {
      async send(message) {
        if (state.down) throw new Error(`provider refused ${message.to}: account suspended`);
        return working.send(message);
      },
    };
    return { provider, working, state };
  }

  it("given an SMS provider that throws, when a code is asked for, then 503 sms_unavailable, not 500 internal_error", async () => {
    const { provider } = flakySms();
    const { send } = setup({ sms: provider });

    const response = await send();

    expect(response.status).toBe(503);
    expect((await errorOf(response)).code).toBe("sms_unavailable");
  });

  it("given an SMS provider that throws an error holding the phone, when a code is asked for, then one error log sms_send_failed and one error report go out, and no log line or report holds the phone, the code or the vendor message", async () => {
    let code = "";
    const provider: SmsProvider = {
      async send(message) {
        code = message.body.match(TEXT)?.[1] ?? "no code";
        throw new Error(VENDOR);
      },
    };
    const { send, lines, errorReporter } = setup({ sms: provider });

    await send();

    const errors = lines.filter((line) => line.level === "error" || line.level === "fatal");
    expect(errors).toHaveLength(1);
    expect(errors[0]?.message).toBe("sms_send_failed");
    expect(errorReporter.captured).toHaveLength(1);
    const written = `${JSON.stringify(lines)} ${JSON.stringify(errorReporter.captured)} ${errorReporter.captured.map((c) => `${String(c.error)} ${String((c.error as Error).cause)}`).join(" ")}`;
    for (const secret of [PHONE, PHONE.slice(1), "5551234567", code, "account suspended"]) {
      expect(written).not.toContain(secret);
    }
  });

  it("given an SMS provider that throws, when a code is asked for, then the sms_send_failed line and the error report carry the request id and the route", async () => {
    const { provider } = flakySms();
    const { send, lines, errorReporter } = setup({ sms: provider });

    const response = await send();
    const requestId = response.headers.get("x-request-id");

    expect(requestId).toBeTruthy();
    const failed = lines.find((line) => line.message === "sms_send_failed");
    expect(failed?.fields).toMatchObject({ requestId, route: "/auth/sms-codes" });
    expect(errorReporter.captured[0]?.context).toMatchObject({
      requestId,
      route: "/auth/sms-codes",
    });
  });

  it("given an SMS provider that throws, when the 503 reaches the error handler, then it writes one constant warn line with code and route, and still only one error line", async () => {
    const { provider } = flakySms();
    const { send, lines } = setup({ sms: provider });

    await send();

    expect(lines.filter((line) => line.message === "reported error")).toEqual([
      {
        level: "warn",
        message: "reported error",
        fields: expect.objectContaining({ code: "sms_unavailable", route: "/auth/sms-codes" }),
      },
    ]);
    expect(lines.filter((line) => line.level === "error")).toHaveLength(1);
  });

  it("given an SMS provider that throws, when a code is asked for, then the code stays stored and counted: a new ask within 30 s answers 429 resend_too_soon (the lost send is accepted)", async () => {
    const { provider } = flakySms();
    const { send, store } = setup({ sms: provider });
    await send();

    at(NOW + 29_000);
    const again = await send();

    expect(store.codes).toHaveLength(1);
    expect(again.status).toBe(429);
    expect((await errorOf(again)).code).toBe("resend_too_soon");
  });

  it("given an SMS provider that throws once and then works, when a code is asked for again after 30 s, then 202 and the new code logs in", async () => {
    const { provider, working, state } = flakySms();
    const { send, verify } = setup({ sms: provider });
    const failed = await send();
    state.down = false;

    at(NOW + 30_000);
    const response = await send();
    const code = working.sent.at(-1)?.body.match(TEXT)?.[1] ?? "no code sent";
    const login = await verify(code);

    expect(failed.status).toBe(503);
    expect(response.status).toBe(202);
    expect(login.status).toBe(200);
  });

  it("Public route, no caller: no change. Given the send fails, when the answer is read, then it says nothing about whether the phone has an account (same 503 for both)", async () => {
    const { provider } = flakySms();
    const { send } = setup({
      sms: provider,
      users: [
        { id: "0193b6a0-7c00-7000-8000-0000000042a1", phone: PHONE, email: "a@login.invalid" },
      ],
    });

    const withAccount = await send(PHONE);
    const without = await send(OTHER_PHONE);

    expect(withAccount.status).toBe(503);
    expect(without.status).toBe(withAccount.status);
    // Each answer has its own requestId; everything else is the same.
    const first = await errorOf(withAccount);
    expect(await errorOf(without)).toEqual({ ...first, requestId: expect.any(String) });
  });
});

describe("POST /auth/sms-codes/verify", () => {
  const session = (body: unknown) => (body as { session: Record<string, string> }).session;

  it("given a code just sent, when the right code is posted, then 200 with the minted session, the code is spent and a second use answers 422 code_invalid", async () => {
    const { send, verify, lastCode, store } = setup();
    await send();

    const first = await verify(lastCode());
    const again = await verify(lastCode());

    expect(first.status).toBe(200);
    expect(Object.keys(session(await first.json())).sort()).toEqual([
      "accessToken",
      "expiresAt",
      "refreshToken",
    ]);
    expect(newestRow(store)?.usedAt).toBeInstanceOf(Date);
    expect(again.status).toBe(422);
    expect((await errorOf(again)).code).toBe("code_invalid");
  });

  it("given a phone with no account, when the right code is posted, then a user is created with that phone and a placeholder email <uuid>@login.invalid, and the session is for that user", async () => {
    const { send, verify, lastCode, minter } = setup();
    await send();

    const response = await verify(lastCode());

    expect(response.status).toBe(200);
    expect(minter.users).toHaveLength(1);
    expect(minter.users[0]?.phone).toBe(PHONE);
    expect(minter.users[0]?.email).toMatch(/^[0-9a-f-]{36}@login\.invalid$/);
    expect(minter.minted).toEqual([minter.users[0]?.id]);
  });

  it("given a phone with an account, when the right code is posted, then no user is created and the session is for that account", async () => {
    const ann = {
      id: "0193b6a0-7c00-7000-8000-0000000042a1",
      phone: PHONE,
      email: "0193b6a0-7c00-7000-8000-0000000042e1@login.invalid",
    };
    const { send, verify, lastCode, minter } = setup({ users: [ann] });
    await send();

    const response = await verify(lastCode());

    expect(response.status).toBe(200);
    expect(minter.users).toEqual([ann]);
    expect(minter.minted).toEqual([ann.id]);
  });

  it("given a code, when a wrong code is posted 4 times, then each answers 422 code_invalid and the right code still works on the 5th try", async () => {
    const { send, verify, lastCode } = setup();
    await send();
    const code = lastCode();

    const wrongs: string[] = [];
    for (let i = 0; i < 4; i++) {
      const response = await verify(wrong(code));
      wrongs.push(`${response.status} ${(await errorOf(response)).code}`);
    }
    const fifth = await verify(code);

    expect(wrongs).toEqual(Array(4).fill("422 code_invalid"));
    expect(fifth.status).toBe(200);
  });

  it("given a code with 4 wrong tries, when a 5th wrong code is posted, then 422 code_invalid and the right code no longer works", async () => {
    const { send, verify, lastCode } = setup();
    await send();
    const code = lastCode();
    for (let i = 0; i < 4; i++) await verify(wrong(code));

    const fifthWrong = await verify(wrong(code));
    const right = await verify(code);

    expect(fifthWrong.status).toBe(422);
    expect((await errorOf(fifthWrong)).code).toBe("code_invalid");
    expect(right.status).toBe(422);
    expect((await errorOf(right)).code).toBe("code_invalid");
  });

  it("given a code sent 10 minutes ago, when the right code is posted, then 422 code_invalid", async () => {
    const { send, verify, lastCode } = setup();
    await send();

    at(NOW + 10 * MINUTE);
    const response = await verify(lastCode());

    expect(response.status).toBe(422);
    expect((await errorOf(response)).code).toBe("code_invalid");
  });

  it("given a phone that was never sent a code, when any code is posted, then 422 code_invalid with the same message as a wrong code", async () => {
    const { send, verify, lastCode } = setup();
    await send();

    const wrongAnswer = await verify(wrong(lastCode()));
    const neverSent = await verify("123456", OTHER_PHONE);

    expect(neverSent.status).toBe(422);
    const [a, b] = [await errorOf(wrongAnswer), await errorOf(neverSent)];
    expect(b.code).toBe("code_invalid");
    expect(b.message).toBe(a.message);
  });

  it("given a code that is not 6 digits, when it is posted, then 400 validation_failed and no try is counted", async () => {
    const { send, verify, store } = setup();
    await send();

    const response = await verify("12345");

    expect(response.status).toBe(400);
    expect((await errorOf(response)).code).toBe("validation_failed");
    expect(newestRow(store)?.wrongTries).toBe(0);
  });

  it("given 20 verify calls from one address in 15 minutes, when one more comes, then 429 rate_limited and no try is counted on the code", async () => {
    const { send, verify, lastCode, store } = setup();
    await send(PHONE, OTHER_IP);
    for (let i = 0; i < 20; i++) {
      at(NOW + i * 30_000);
      expect((await verify("123456", phoneNo(i), IP)).status).toBe(422);
    }

    at(NOW + 14 * MINUTE);
    const response = await verify(wrong(lastCode()), PHONE, IP);

    expect(response.status).toBe(429);
    expect((await errorOf(response)).code).toBe("rate_limited");
    expect(newestRow(store)?.wrongTries).toBe(0);
  });

  it("given the minter fails before the session was issued, when the right code is posted, then 503 auth_unavailable, the code is not spent and its tries are unchanged", async () => {
    let down = true;
    const working = createFakeSessionMinter({ users: [] });
    const flaky: SessionMinter = {
      ...working,
      ensurePhoneUser: (phone) => working.ensurePhoneUser(phone),
      mint: async (userId) => {
        if (down) throw new Error("supabase auth is unreachable");
        return working.mint(userId);
      },
    };
    const { send, verify, lastCode, store } = setup({ minter: flaky });
    await send();
    await verify(wrong(lastCode()));

    const failed = await verify(lastCode());
    const row = { ...newestRow(store) };
    down = false;
    const retry = await verify(lastCode());

    expect(failed.status).toBe(503);
    expect((await errorOf(failed)).code).toBe("auth_unavailable");
    expect(row.usedAt).toBeNull();
    expect(row.wrongTries).toBe(1);
    expect(retry.status).toBe(200);
  });

  it("given a phone held only by a removed person, when the right code is posted, then 422 code_invalid, no session is made and no login row is written (Edan #130)", async () => {
    const working = createFakeSessionMinter({ users: [] });
    const removed: SessionMinter = {
      ...working,
      ensurePhoneUser: async () => null,
      mint: (userId) => working.mint(userId),
    };
    const { send, verify, lastCode, store } = setup({ minter: removed });
    await send();

    const response = await verify(lastCode());

    expect(response.status).toBe(422);
    expect((await errorOf(response)).code).toBe("code_invalid");
    expect(working.minted).toEqual([]);
    expect(store.logins).toEqual([]);
  });

  it("given a right code whose session is still being minted, when another code is sent meanwhile, then the send is not kept waiting", async () => {
    let open: () => void = () => undefined;
    const gate = new Promise<void>((resolve) => {
      open = resolve;
    });
    let started: () => void = () => undefined;
    const minting = new Promise<void>((resolve) => {
      started = resolve;
    });
    const working = createFakeSessionMinter({ users: [] });
    const slow: SessionMinter = {
      ...working,
      ensurePhoneUser: (phone) => working.ensurePhoneUser(phone),
      mint: async (userId) => {
        started();
        await gate;
        return working.mint(userId);
      },
    };
    const { send, verify, lastCode } = setup({ minter: slow });
    await send();
    const verifying = verify(lastCode());
    await minting;

    const waited = await Promise.race([
      Promise.resolve(send(OTHER_PHONE, OTHER_IP)).then((response) => response.status),
      new Promise((resolve) => setTimeout(() => resolve("still waiting"), 500)),
    ]);
    open();

    expect(waited).toBe(202);
    expect((await verifying).status).toBe(200);
  });

  it("given two right-code posts at once, when they run, then only one gets a session", async () => {
    const { send, verify, lastCode, minter } = setup();
    await send();
    const code = lastCode();

    const responses = await Promise.all([verify(code), verify(code)]);

    expect(responses.map((r) => r.status).sort()).toEqual([200, 422]);
    expect(minter.minted).toHaveLength(1);
  });

  it("given no SUPABASE_URL or no SUPABASE_SECRET_KEY, when the right code is posted, then verify answers 503", async () => {
    const { createSessionMinter } = await import("../../../../integrations/auth-session");
    const unavailable = createSessionMinter(
      { SUPABASE_URL: undefined, SUPABASE_SECRET_KEY: undefined },
      {
        db: createFakeDb(() => []),
        logger: captureLogger().logger,
        errorReporter: createFakeErrorReporter(),
      },
    );
    const { send, verify, lastCode } = setup({ minter: unavailable });
    await send();

    const response = await verify(lastCode());

    expect(response.status).toBe(503);
    expect((await errorOf(response)).code).toBe("auth_unavailable");
  });

  it("given a session is minted, when it is logged, then the log is session.minted with user id and method sms_code and nothing else personal", async () => {
    const { send, verify, lastCode, lines, minter } = setup();
    await send();

    await verify(lastCode());

    const minted = lines.filter((line) => line.message === "session.minted");
    expect(minted.length).toBeGreaterThan(0);
    for (const line of minted) {
      expect(line).toEqual({
        level: "info",
        message: "session.minted",
        fields: { userId: minter.minted[0], method: "sms_code" },
      });
    }
    expect(JSON.stringify(lines)).not.toContain(PHONE);
  });
});

// B150 (SMS login hardening): release a claimed code only before the session exists.
// Spec: agent-os/specs/2026-12-15-1626-sms-login-hardening
/** The fake minter's test switch: fail mint before or after Supabase issued the session. */
type FailMint = "before_issue" | "after_issue" | null;
const failMint = (minter: SessionMinter, when: FailMint) =>
  (minter as SessionMinter & { failMint(when: FailMint): void }).failMint(when);
/** The error body without the request id, which differs per request. */
const bodyOf = async (response: Response) => {
  const { requestId: _requestId, ...rest } = await errorOf(response);
  return { status: response.status, ...rest };
};

describe("POST /auth/sms-codes/verify: release only before the session exists (B150)", () => {
  it("given ensurePhoneUser fails, when the right code is posted, then 503 auth_unavailable, the code is released and a second try with it logs in", async () => {
    let down = true;
    const working = createFakeSessionMinter({ users: [] });
    const flaky: SessionMinter = {
      ...working,
      ensurePhoneUser: async (phone) => {
        if (down) throw new Error("supabase auth is unreachable");
        return working.ensurePhoneUser(phone);
      },
      mint: (userId) => working.mint(userId),
    };
    const { send, verify, lastCode, store } = setup({ minter: flaky });
    await send();

    const failed = await verify(lastCode());
    const usedAt = newestRow(store)?.usedAt;
    down = false;
    const retry = await verify(lastCode());

    expect(failed.status).toBe(503);
    expect((await errorOf(failed)).code).toBe("auth_unavailable");
    expect(usedAt).toBeNull();
    expect(retry.status).toBe(200);
  });

  it("given mint fails before the session was issued, when the right code is posted, then 503 auth_unavailable, the code is released and its tries are unchanged", async () => {
    const { send, verify, lastCode, store, minter } = setup();
    await send();
    await verify(wrong(lastCode()));
    failMint(minter, "before_issue");

    const failed = await verify(lastCode());

    const row = newestRow(store);
    expect(failed.status).toBe(503);
    expect((await errorOf(failed)).code).toBe("auth_unavailable");
    expect(row?.usedAt).toBeNull();
    expect(row?.wrongTries).toBe(1);
  });

  it("given mint fails after the session may have been issued, when the right code is posted, then 503 auth_unavailable and the code stays spent: the same code again answers 422 code_invalid", async () => {
    const { send, verify, lastCode, store, minter } = setup();
    await send();
    failMint(minter, "after_issue");

    const failed = await verify(lastCode());
    const usedAt = newestRow(store)?.usedAt;
    failMint(minter, null);
    const again = await verify(lastCode());

    expect(failed.status).toBe(503);
    expect((await errorOf(failed)).code).toBe("auth_unavailable");
    expect(usedAt).toBeInstanceOf(Date);
    expect(again.status).toBe(422);
    expect((await errorOf(again)).code).toBe("code_invalid");
  });

  it("given mint fails after the session may have been issued, when the right code is posted, then one warn sms_code_kept_spent is logged with no phone, code or user id", async () => {
    const { send, verify, lastCode, lines, minter } = setup();
    await send();
    const code = lastCode();
    failMint(minter, "after_issue");

    await verify(code);

    const kept = lines.filter((line) => line.message === "sms_code_kept_spent");
    const userId = String(minter.users[0]?.id);
    expect(kept).toHaveLength(1);
    expect(kept[0]?.level).toBe("warn");
    const text = JSON.stringify(kept);
    for (const secret of [PHONE, PHONE.slice(1), code, userId]) {
      expect(text).not.toContain(secret);
    }
  });

  it("given the unavailable minter, when the right code is posted, then 503 auth_unavailable and the code is released", async () => {
    const { createSessionMinter } = await import("../../../../integrations/auth-session");
    const unavailable = createSessionMinter(
      { SUPABASE_URL: undefined, SUPABASE_SECRET_KEY: undefined },
      {
        db: createFakeDb(() => []),
        logger: captureLogger().logger,
        errorReporter: createFakeErrorReporter(),
      },
    );
    const { send, verify, lastCode, store } = setup({ minter: unavailable });
    await send();

    const response = await verify(lastCode());

    expect(response.status).toBe(503);
    expect((await errorOf(response)).code).toBe("auth_unavailable");
    expect(newestRow(store)?.usedAt).toBeNull();
  });
});

// B229: one login row per minted session, not tied to a business (Edan, issue #130).
// Spec: agent-os/specs/2026-12-18-1645-login-events-log
describe("POST /auth/sms-codes/verify: login log (B229)", () => {
  it("given a right code, when it is posted, then 200 and one login row with the minted session's user id and method sms_code is written", async () => {
    const { send, verify, lastCode, store, minter } = setup();
    await send();

    const response = await verify(lastCode());

    expect(response.status).toBe(200);
    expect(store.logins).toEqual([{ userId: minter.minted[0], method: "sms_code" }]);
  });

  it("given a wrong code, no live code or a rate limited verify, when it is posted, then no login row is written", async () => {
    const { send, verify, lastCode, store } = setup();
    await send();
    const code = lastCode();

    const wrongAnswer = await verify(wrong(code));
    const neverSent = await verify("123456", OTHER_PHONE);
    for (let i = 0; i < 18; i++) await verify("123456", phoneNo(i));
    const limited = await verify(code);

    expect([wrongAnswer.status, neverSent.status, limited.status]).toEqual([422, 422, 429]);
    expect(store.logins).toEqual([]);
  });

  it("given minting fails before or after the session may exist, when the right code is posted, then 503 auth_unavailable and no login row is written", async () => {
    const { send, verify, lastCode, store, minter } = setup();
    await send();
    failMint(minter, "before_issue");
    const before = await verify(lastCode());
    failMint(minter, "after_issue");

    const after = await verify(lastCode());

    expect([before.status, after.status]).toEqual([503, 503]);
    expect((await errorOf(after)).code).toBe("auth_unavailable");
    expect(store.logins).toEqual([]);
  });

  it("given the login row can't be written, when the right code is posted, then 500 internal_error with no session in the answer, and the code stays spent", async () => {
    const { send, verify, lastCode, store } = setup();
    await send();
    store.recordLogin = async () => {
      throw new Error("database down");
    };

    const response = await verify(lastCode());

    const body = (await response.json()) as Record<string, unknown>;
    expect(response.status).toBe(500);
    expect((body as unknown as ApiError).error.code).toBe("internal_error");
    expect(body).not.toHaveProperty("session");
    expect(newestRow(store)?.usedAt).toBeInstanceOf(Date);
  });

  it("given two right-code posts at once, when they run, then one login row is written", async () => {
    const { send, verify, lastCode, store } = setup();
    await send();
    const code = lastCode();

    await Promise.all([verify(code), verify(code)]);

    expect(store.logins).toHaveLength(1);
  });
});

// B262: the code check takes the install's random device id; the login row keeps only its HMAC.
// Spec: agent-os/specs/2026-12-18-2330-new-device-login
describe("POST /auth/sms-codes/verify: device id (B262)", () => {
  const DEVICE = "0193b6a0-7c00-7000-8000-000000000262";
  const deviceHmac = (id: string) =>
    createHmac("sha256", SECRET).update(`device:${id}`).digest("hex");

  it("given a right code with a deviceId, when it is posted, then 200 and the login row keeps the device's hmac, never the raw id", async () => {
    const { send, post, lastCode, store, minter } = setup();
    await send();

    const response = await post("/auth/sms-codes/verify", {
      phone: PHONE,
      code: lastCode(),
      deviceId: DEVICE,
    });

    expect(response.status).toBe(200);
    expect(store.logins).toEqual([
      { userId: minter.minted[0], method: "sms_code", deviceHmac: deviceHmac(DEVICE) },
    ]);
    expect(JSON.stringify(store.logins)).not.toContain(DEVICE);
  });

  it("given a right code with no deviceId, when it is posted, then 200 and the login row has no device", async () => {
    const { send, verify, lastCode, store } = setup();
    await send();

    const response = await verify(lastCode());

    expect(response.status).toBe(200);
    expect(store.logins).toHaveLength(1);
    expect(store.logins[0]).not.toHaveProperty("deviceHmac");
  });

  it("given a deviceId that is not a UUID, when it is posted, then 400 validation_failed and no code is spent", async () => {
    const { send, post, lastCode, store } = setup();
    await send();

    const response = await post("/auth/sms-codes/verify", {
      phone: PHONE,
      code: lastCode(),
      deviceId: "iphone-of-dana",
    });

    expect(response.status).toBe(400);
    expect((await errorOf(response)).code).toBe("validation_failed");
    expect(newestRow(store)?.usedAt).toBeNull();
    expect(store.logins).toEqual([]);
  });

  it("given a wrong code with a deviceId, when it is posted, then 422 code_invalid and no login row is written", async () => {
    const { send, post, lastCode, store } = setup();
    await send();

    const response = await post("/auth/sms-codes/verify", {
      phone: PHONE,
      code: wrong(lastCode()),
      deviceId: DEVICE,
    });

    expect(response.status).toBe(422);
    expect((await errorOf(response)).code).toBe("code_invalid");
    expect(store.logins).toEqual([]);
  });
});

describe("POST /auth/sms-codes/verify: permissions (B150)", () => {
  it("Public pre-login route, no caller: no change. Given no live code and given a wrong code, when the answers are read, then both are the same 422 code_invalid body", async () => {
    const { send, verify, lastCode } = setup();
    await send();

    const wrongCode = await bodyOf(await verify(wrong(lastCode())));
    const noLiveCode = await bodyOf(await verify("123456", OTHER_PHONE));

    expect(wrongCode).toMatchObject({ status: 422, code: "code_invalid" });
    expect(noLiveCode).toEqual(wrongCode);
  });
});
