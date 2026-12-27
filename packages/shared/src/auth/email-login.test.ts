// B132 (spec 2026-12-15-0510-login-without-sms): the phone app's Create account, Email code,
// Forgot password and New password steps, over a fake API and session adopter.
import { describe, expect, it } from "vitest";
import { type ApiClient, type ApiResult, createApiClient } from "../contract/client";
import type { RouteContract } from "../contract/route";
import {
  askPasswordReset,
  askSignUpCode,
  checkSignUpForm,
  finishPasswordReset,
  finishSignUp,
  type SignUpForm,
  signUpDetails,
} from "./email-login";

const NOW = new Date("2026-12-19T15:00:00Z");
const SESSION = {
  accessToken: "access",
  refreshToken: "refresh",
  expiresAt: "2026-12-19T16:00:00Z",
};

type Answer = ApiResult<unknown>;
const fail = (status: number, code: string, details?: { path: string; message: string }[]) =>
  ({ ok: false, status, error: { code, message: "m", ...(details ? { details } : {}) } }) as Answer;

/** A fake API: one answer per route id, and every call kept. */
function fakeApi(answers: Record<string, Answer>) {
  const calls: { id: string; body: unknown }[] = [];
  const api = {
    call: (async (route: RouteContract, input: { body?: unknown }) => {
      calls.push({ id: route.id, body: input.body });
      return answers[route.id] ?? { ok: true, value: { session: SESSION } };
    }) as ApiClient["call"],
  };
  return { api, calls };
}

function fakeAdopter(keeps = true) {
  const adopted: { accessToken: string; refreshToken: string }[] = [];
  return {
    adopted,
    adoptSession: async (tokens: { accessToken: string; refreshToken: string }) => {
      adopted.push(tokens);
      return keeps;
    },
  };
}

const form = (parts: Partial<SignUpForm> = {}): SignUpForm => ({
  name: "Dani Levi",
  email: "Dani@Example.com ",
  phone: "214-555-0142",
  password: "blue-van-keys-42",
  ...parts,
});

describe("Create account (B132)", () => {
  // agent-os/specs/2026-12-26-1615-phone-any-country
  it("Given a phone abroad, then it passes and goes out whole; a picked country with no number is no phone", () => {
    const abroad = form({ phone: "+972 050-123-4567" });
    const onlyCountry = form({ phone: "+972 " });

    expect(checkSignUpForm(abroad)).toEqual({});
    expect(signUpDetails(abroad).phone).toBe("+972501234567");
    expect(checkSignUpForm(onlyCountry)).toEqual({});
    expect(signUpDetails(onlyCountry).phone).toBeNull();
  });

  it("Given a name, an email, an optional phone and a password of at least 10 characters, when the form is checked, then it passes; empty, bad or short fields are each marked", () => {
    expect(checkSignUpForm(form())).toEqual({});
    expect(checkSignUpForm(form({ phone: "" }))).toEqual({});
    expect(
      checkSignUpForm({ name: " ", email: "dani@", phone: "12", password: "short-pw1" }),
    ).toEqual({ name: "required", email: "invalid", phone: "invalid", password: "too_short" });
    expect(checkSignUpForm(form({ password: "x".repeat(129) }))).toEqual({
      password: "too_long",
    });
  });

  it("Given a valid form, when Email me a code is tapped, then the code is asked with the email and the password, and the code screen gets the trimmed details", async () => {
    const { api, calls } = fakeApi({
      sendSignUpCode: { ok: true, value: { resendAfterSeconds: 30, expiresInSeconds: 600 } },
    });

    const result = await askSignUpCode(api, form(), NOW);

    expect(result).toEqual({ kind: "sent", sentAt: NOW });
    expect(calls).toEqual([
      {
        id: "sendSignUpCode",
        body: { email: "Dani@Example.com ", password: "blue-van-keys-42" },
      },
    ]);
    expect(signUpDetails(form())).toEqual({
      name: "Dani Levi",
      email: "dani@example.com",
      phone: "+12145550142",
      password: "blue-van-keys-42",
    });
  });

  it("Given a form with a problem, when Email me a code is tapped, then nothing is sent", async () => {
    const { api, calls } = fakeApi({});

    const result = await askSignUpCode(api, form({ email: "" }), NOW);

    expect(result).toEqual({ kind: "invalid", problems: { email: "required" } });
    expect(calls).toEqual([]);
  });

  it("Given the API turns the password down, when a code is asked, then the password field is marked with the reason", async () => {
    for (const reason of ["too_short", "too_long", "leaked"]) {
      const { api } = fakeApi({
        sendSignUpCode: fail(422, "password_rejected", [{ path: "password", message: reason }]),
      });

      expect(await askSignUpCode(api, form(), NOW)).toEqual({
        kind: "invalid",
        problems: { password: reason },
      });
    }
  });

  it("Given the API answers resend_too_soon, rate_limited or email_unavailable, when a code is asked, then the screen shows wait, limited or failed", async () => {
    const answers = [
      fail(429, "resend_too_soon"),
      fail(429, "rate_limited"),
      fail(503, "email_unavailable"),
    ];
    const kinds = [];
    for (const answer of answers) {
      kinds.push((await askSignUpCode(fakeApi({ sendSignUpCode: answer }).api, form(), NOW)).kind);
    }

    expect(kinds).toEqual(["wait", "limited", "failed"]);
  });
});

describe("Email code (B132)", () => {
  const details = signUpDetails(form());

  it("Given the right code, when Create account is tapped, then the account is made and the minted session is handed to Supabase", async () => {
    const { api, calls } = fakeApi({});
    const adopter = fakeAdopter();

    const result = await finishSignUp(api, adopter, details, "482917");

    expect(result).toEqual({ kind: "signed_in" });
    expect(calls).toEqual([
      {
        id: "signUp",
        body: {
          email: "dani@example.com",
          code: "482917",
          password: "blue-van-keys-42",
          name: "Dani Levi",
          phone: "+12145550142",
        },
      },
    ]);
    expect(adopter.adopted).toEqual([{ accessToken: "access", refreshToken: "refresh" }]);
  });

  it("Given no phone, when the account is made, then no phone is sent", async () => {
    const { api, calls } = fakeApi({});

    await finishSignUp(api, fakeAdopter(), signUpDetails(form({ phone: "" })), "482917");

    expect(calls[0]?.body).not.toHaveProperty("phone");
  });

  it("Given a wrong code, a refused password, too many tries, a lost session or a down API, when the account is made, then the screen shows each and no session is kept", async () => {
    const cases: [ReturnType<typeof fakeApi>, ReturnType<typeof fakeAdopter>][] = [
      [fakeApi({ signUp: fail(422, "code_invalid") }), fakeAdopter()],
      [
        fakeApi({
          signUp: fail(422, "password_rejected", [{ path: "password", message: "leaked" }]),
        }),
        fakeAdopter(),
      ],
      [fakeApi({ signUp: fail(429, "rate_limited") }), fakeAdopter()],
      [fakeApi({}), fakeAdopter(false)],
      [fakeApi({ signUp: fail(503, "auth_unavailable") }), fakeAdopter()],
    ];

    const results = [];
    for (const [{ api }, adopter] of cases) {
      results.push(await finishSignUp(api, adopter, details, "482917"));
    }

    expect(results).toEqual([
      { kind: "wrong_code" },
      { kind: "password", problem: "leaked" },
      { kind: "limited" },
      // The account is there: only the session is missing (B696).
      { kind: "log_in_next" },
      { kind: "failed" },
    ]);
  });
});

describe("Forgot password and New password (B132)", () => {
  it("Given an email or username, when Email me a code is tapped, then a reset is asked for it; an empty name sends nothing", async () => {
    const { api, calls } = fakeApi({
      requestPasswordReset: { ok: true, value: { resendAfterSeconds: 30, expiresInSeconds: 600 } },
    });

    const sent = await askPasswordReset(api, " dani@example.com ", NOW);
    const empty = await askPasswordReset(api, "  ", NOW);

    expect(sent).toEqual({ kind: "sent", sentAt: NOW });
    expect(empty).toEqual({ kind: "invalid" });
    expect(calls).toEqual([{ id: "requestPasswordReset", body: { name: "dani@example.com" } }]);
  });

  it("Given the right code and a new password, when Save and log in is tapped, then the reset is confirmed and the session is handed to Supabase", async () => {
    const { api, calls } = fakeApi({});
    const adopter = fakeAdopter();

    const result = await finishPasswordReset(api, adopter, {
      name: "dani@example.com",
      code: "482917",
      password: "red-truck-locks-77",
      deviceId: null,
    });

    expect(result).toEqual({ kind: "signed_in" });
    expect(calls).toEqual([
      {
        id: "confirmPasswordReset",
        body: { name: "dani@example.com", code: "482917", password: "red-truck-locks-77" },
      },
    ]);
    expect(adopter.adopted).toHaveLength(1);
  });

  it("Given a new password under 10 characters, when Save and log in is tapped, then it is refused on the phone and nothing is sent", async () => {
    const { api, calls } = fakeApi({});

    const result = await finishPasswordReset(api, fakeAdopter(), {
      name: "dani@example.com",
      code: "482917",
      password: "short",
      deviceId: null,
    });

    expect(result).toEqual({ kind: "password", problem: "too_short" });
    expect(calls).toEqual([]);
  });
});

// B281 (spec 2026-12-19-1145-reset-device-id): the reset's log in sends the install's id like
// logIn does; null leaves the key out.
describe("Reset log in device id (B281)", () => {
  const DEVICE = "0193b6a0-7c00-7000-8000-000000000281";

  it("Given finishPasswordReset with a deviceId, when it is sent, then the confirmPasswordReset body carries it", async () => {
    const { api, calls } = fakeApi({});

    const result = await finishPasswordReset(api, fakeAdopter(), {
      name: "dani@example.com",
      code: "482917",
      password: "red-truck-locks-77",
      deviceId: DEVICE,
    });

    expect(result).toEqual({ kind: "signed_in" });
    expect(calls).toEqual([
      {
        id: "confirmPasswordReset",
        body: {
          name: "dani@example.com",
          code: "482917",
          password: "red-truck-locks-77",
          deviceId: DEVICE,
        },
      },
    ]);
  });

  it("Given finishPasswordReset with a null deviceId, when it is sent, then the body has no deviceId key and the reset still signs in", async () => {
    const { api, calls } = fakeApi({});
    const adopter = fakeAdopter();

    const result = await finishPasswordReset(api, adopter, {
      name: "dani@example.com",
      code: "482917",
      password: "red-truck-locks-77",
      deviceId: null,
    });

    expect(result).toEqual({ kind: "signed_in" });
    expect(calls).toHaveLength(1);
    expect(calls[0]?.body).not.toHaveProperty("deviceId");
    expect(adopter.adopted).toHaveLength(1);
  });
});

// Spec: agent-os/specs/2026-12-26-1515-lost-answer-sign-up (B732), "A lost answer (shared)". The real
// API client on a fake fetch, so what counts as "no answer" is the client's own.
describe("A lost answer (B732)", () => {
  const steps = [
    [
      "a sign up",
      (api: ApiClient, adopter: ReturnType<typeof fakeAdopter>, code: string) =>
        finishSignUp(api, adopter, signUpDetails(form()), code),
    ],
    [
      "a reset",
      (api: ApiClient, adopter: ReturnType<typeof fakeAdopter>, code: string) =>
        finishPasswordReset(api, adopter, {
          name: "dani@example.com",
          code,
          password: "red-truck-locks-77",
          deviceId: null,
        }),
    ],
  ] as const;

  function clientOn(answer: () => Response, baseUrl: string | undefined = "https://api.test") {
    let sent = 0;
    const api = createApiClient({
      baseUrl,
      fetch: async () => {
        sent += 1;
        return answer();
      },
      getAccessToken: async () => null,
      onUnauthorized: () => undefined,
      newId: () => "0193b6a0-7c00-7000-8000-000000000732",
    });
    return { api, sent: () => sent };
  }

  const refusal = (status: number, code: string) =>
    new Response(JSON.stringify({ error: { code, message: "m" } }), { status });
  const lost: [string, () => Response][] = [
    [
      "no answer",
      () => {
        throw new TypeError("Network request failed");
      },
    ],
    ["a 200 that can't be read", () => new Response("<html>", { status: 200 })],
    ["a 500", () => refusal(500, "internal_error")],
  ];

  it.each(steps.flatMap(([step, finish]) => lost.map((one) => [step, ...one, finish] as const)))(
    "Given %s that gets %s, when it ends, then it is `unknown` and no session is kept",
    async (_step, _name, answer, finish) => {
      const { api, sent } = clientOn(answer);
      const adopter = fakeAdopter();

      const result = await finish(api, adopter, "482917");

      expect(sent()).toBe(1);
      expect(result).toEqual({ kind: "unknown" });
      expect(adopter.adopted).toEqual([]);
    },
  );

  it.each(steps)(
    "Given %s that the API answers with `auth_unavailable`, then it is `failed`",
    async (_step, finish) => {
      const { api, sent } = clientOn(() => refusal(503, "auth_unavailable"));

      const result = await finish(api, fakeAdopter(), "482917");

      expect(sent()).toBe(1);
      expect(result).toEqual({ kind: "failed" });
    },
  );

  // B744 (spec 2026-12-26-2050-reset-saved-words), "Shared".
  it("Given a reset that the API answers with `password_saved`, when it ends, then it is `log_in_next` and no session is kept", async () => {
    const { api, sent } = clientOn(() => refusal(503, "password_saved"));
    const adopter = fakeAdopter();
    const reset = steps[1][1];

    const result = await reset(api, adopter, "482917");

    expect(sent()).toBe(1);
    expect(result).toEqual({ kind: "log_in_next" });
    expect(adopter.adopted).toEqual([]);
  });

  it.each(steps)(
    "Given %s that was never sent because its fields are wrong, then it is `failed`",
    async (_step, finish) => {
      const { api, sent } = clientOn(() => refusal(500, "internal_error"));

      const result = await finish(api, fakeAdopter(), "12");

      expect(sent()).toBe(0);
      expect(result).toEqual({ kind: "failed" });
    },
  );

  it.each(steps)(
    "Given %s that was never sent because config has no API URL, then it is `failed`",
    async (_step, finish) => {
      const { api, sent } = clientOn(() => refusal(500, "internal_error"), "");

      const result = await finish(api, fakeAdopter(), "482917");

      expect(sent()).toBe(0);
      expect(result).toEqual({ kind: "failed" });
    },
  );
});
