// B132 acceptance: how an emailed code is made and checked, seen at node:crypto through the routes.
// Spec: agent-os/specs/2026-12-15-0510-login-without-sms (acceptance.md, "Emailed codes")
// Its own file: node:crypto is wrapped here (counts only, real results), not in other tests.
// Sits next to email-code.ts, the code maker it watches; the calls still go through the routes.
import type * as Crypto from "node:crypto";
import { beforeEach, describe, expect, it, vi } from "vitest";
import { createApp } from "../../../../app";
import { createFakeSessionMinter } from "../../../../integrations/auth-session";
import { createFakeEmailSender } from "../../../../integrations/email";
import { createFakeDb } from "../../../../platform/db";
import type { Logger } from "../../../../platform/logger";
import { createFakeErrorReporter } from "../../../../platform/monitoring";
import { createMemoryEmailCodeStore, createMemoryUserLoginStore } from "../../index";

const seen = vi.hoisted(() => ({
  hmacs: [] as { key: string; input: string; digest: string }[],
  compares: 0,
  random: 0,
}));

vi.mock("node:crypto", async (importOriginal) => {
  const real = await importOriginal<typeof Crypto>();
  const counted =
    <A extends unknown[], R>(run: (...args: A) => R) =>
    (...args: A): R => {
      seen.random += 1;
      return run(...args);
    };
  const wrapped = {
    ...real,
    createHmac: (algorithm: string, key: Crypto.BinaryLike, options?: unknown) => {
      const hmac = real.createHmac(algorithm, key, options as undefined);
      let input = "";
      const update = hmac.update.bind(hmac);
      const digest = hmac.digest.bind(hmac);
      Object.assign(hmac, {
        update: (data: Crypto.BinaryLike, encoding?: Crypto.Encoding) => {
          input += String(data);
          if (encoding) update(data as string, encoding);
          else update(data);
          return hmac;
        },
        digest: (encoding?: Crypto.BinaryToTextEncoding) => {
          const out = encoding ? digest(encoding) : digest();
          seen.hmacs.push({ key: String(key), input, digest: out.toString("hex") });
          return out;
        },
      });
      return hmac;
    },
    timingSafeEqual: (a: NodeJS.ArrayBufferView, b: NodeJS.ArrayBufferView) => {
      seen.compares += 1;
      return real.timingSafeEqual(a, b);
    },
    randomInt: counted(real.randomInt as (...args: unknown[]) => number),
    randomBytes: counted(real.randomBytes as (...args: unknown[]) => Buffer),
    randomFillSync: counted(real.randomFillSync as (...args: unknown[]) => unknown),
    getRandomValues: counted(real.getRandomValues as (...args: unknown[]) => unknown),
  };
  return { ...wrapped, default: wrapped };
});

const silent: Logger = {
  debug: () => undefined,
  info: () => undefined,
  warn: () => undefined,
  error: () => undefined,
  fatal: () => undefined,
  child: () => silent,
};

const SECRET = "test-limits-hmac-secret-0123456789abcdef";
const EMAIL = "sam@example.com";
const PASSWORD = "blue-van-keys-42";

function setup() {
  const email = createFakeEmailSender();
  const codes = createMemoryEmailCodeStore();
  const app = createApp({
    logger: silent,
    errorReporter: createFakeErrorReporter(),
    verifyToken: async () => {
      throw new Error("no sign-in on /auth routes");
    },
    db: createFakeDb(() => []),
    email,
    sessionMinter: createFakeSessionMinter({ users: [] }),
    emailCodes: codes,
    userLogins: createMemoryUserLoginStore([]),
    leakedPasswords: { isLeaked: async () => false },
    trustedProxyCount: 1,
    limitsHmacSecret: SECRET,
  });
  const post = (path: string, body: unknown) =>
    app.request(path, {
      method: "POST",
      headers: { "content-type": "application/json", "x-forwarded-for": "1.2.3.4" },
      body: JSON.stringify(body),
    });
  const askSignUpCode = (to: string) => post("/auth/sign-up/codes", { email: to });
  const signUp = (to: string, code: string) =>
    post("/auth/sign-up", { email: to, code, password: PASSWORD, name: "Sam" });
  const lastCode = (to: string) =>
    email.sent
      .filter((m) => m.to === to)
      .at(-1)
      ?.text.match(/\b(\d{6})\b/)?.[1] ?? "no code";
  return { askSignUpCode, signUp, lastCode, codes };
}

beforeEach(() => {
  seen.hmacs.length = 0;
  seen.compares = 0;
  seen.random = 0;
});

describe("Emailed codes (B132): making and checking a code", () => {
  it("Given a code is asked for, when the API makes it, then it is 6 digits from a secure random source and only a keyed HMAC of it is stored", async () => {
    const { askSignUpCode, lastCode, codes } = setup();

    const sent = await askSignUpCode(EMAIL);
    const randomForSend = seen.random;
    seen.random = 0;
    const refused = await askSignUpCode(EMAIL);
    const randomForRefused = seen.random;

    const code = lastCode(EMAIL);
    const row = codes.codes[0];
    const keyed = seen.hmacs.find((h) => h.digest === row?.codeHmac);
    expect(sent.status).toBe(202);
    expect(refused.status).toBe(429);
    expect(code).toMatch(/^\d{6}$/);
    expect(randomForSend).toBeGreaterThan(randomForRefused);
    expect(row?.codeHmac).toMatch(/^[0-9a-f]{64}$/);
    expect(keyed?.key).toBe(SECRET);
    expect(keyed?.input).toContain(code);
    expect(JSON.stringify(codes.codes)).not.toContain(code);
  });

  it("Given no live code for an address, when a code is typed, then one constant-time compare against a dummy HMAC still runs", async () => {
    const { askSignUpCode, signUp, lastCode } = setup();
    await askSignUpCode(EMAIL);
    const wrong = lastCode(EMAIL) === "000000" ? "111111" : "000000";

    seen.compares = 0;
    const wrongCode = await signUp(EMAIL, wrong);
    const comparesForWrong = seen.compares;
    seen.compares = 0;
    const noCode = await signUp("nobody@example.com", "123456");
    const comparesForNoCode = seen.compares;

    expect(wrongCode.status).toBe(422);
    expect(noCode.status).toBe(422);
    expect(comparesForNoCode).toBe(1);
    expect(comparesForNoCode).toBe(comparesForWrong);
  });
});
