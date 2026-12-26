// Spec: agent-os/specs/2026-12-26-1000-late-answers-after-log-out (B697), "The API client": the
// app's own `api`, with its real session store, on a fake Supabase client and a fake fetch.
import { type AuthSession, changePassword, deleteMyAccount, getHealth } from "@jovi/shared";
import { beforeEach, describe, expect, it, vi } from "vitest";
import { api, offlineSignal, sessionStore } from "./app-auth";

const phone = vi.hoisted(() => ({
  session: null as { userId: string; accessToken: string } | null,
  listeners: new Set<(session: { userId: string; accessToken: string } | null) => void>(),
}));
vi.mock("../../config", () => ({
  config: {
    EXPO_PUBLIC_API_URL: "https://api.test",
    EXPO_PUBLIC_SUPABASE_URL: "https://project.test",
    EXPO_PUBLIC_SUPABASE_PUBLISHABLE_KEY: "key",
  },
}));
vi.mock("expo-crypto", () => ({ randomUUID: () => "0193b6a0-7c00-7000-8000-0000000000b1" }));
vi.mock("./device-storage", () => ({ deviceStorage: {} }));
vi.mock("./supabase-auth-client", () => ({
  createSupabaseAuthClient: () => ({
    getSession: async () => phone.session,
    onSessionChange: (listener: (session: AuthSession | null) => void) => {
      phone.listeners.add(listener);
      return () => phone.listeners.delete(listener);
    },
    signOut: async () => become(null),
  }),
}));

const ANN: AuthSession = { userId: "ann", accessToken: "ann-1" };
const OLIVE: AuthSession = { userId: "olive", accessToken: "olive-1" };
const ENDED = { ok: false, error: { code: "session_ended" } };

/** Supabase's client says who is signed in now. */
function become(session: AuthSession | null) {
  phone.session = session;
  for (const listener of phone.listeners) listener(session);
}

const json = (status: number, body: unknown) =>
  new Response(JSON.stringify(body), { status, headers: { "content-type": "application/json" } });
const refusal = (status: number, code: string) => json(status, { error: { code, message: code } });

/**
 * Every call is answered with `answer`, once `during` ran, and one with no token with the API's own
 * 401, as on every route but the public ones. Gives the tokens that were sent.
 */
function answers(
  answer: () => Response,
  during: () => void = () => undefined,
  { isPublic = false } = {},
) {
  const tokens: (string | null)[] = [];
  vi.stubGlobal("fetch", async (_url: string, init: { headers: Headers }) => {
    const token = init.headers.get("authorization");
    tokens.push(token);
    during();
    return token || isPublic ? answer() : refusal(401, "not_signed_in");
  });
  return tokens;
}
const healthy = () => json(200, { status: "ok" });
const askHealth = () => api.call(getHealth, {});

beforeEach(async () => {
  phone.listeners.clear();
  phone.session = ANN;
  await sessionStore.start();
  become(ANN);
});

describe("an answer that lands after the session ended", () => {
  it("Given a call on its way, when the person logs out before an OK answer, then the call answers a `session_ended` failure", async () => {
    answers(healthy, () => become(null));

    const answer = await askHealth();

    expect(answer).toMatchObject(ENDED);
    // No status: a write may still have worked.
    expect(answer).not.toHaveProperty("status");
  });

  it("Given a call on its way, when the person logs out before a refusal, then the call answers `session_ended`, not the refusal", async () => {
    const body = { currentPassword: "blue-van-keys-41", newPassword: "blue-van-keys-42" };
    answers(
      () => refusal(422, "current_password_wrong"),
      () => become(null),
    );

    expect(await api.call(changePassword, { body })).toMatchObject(ENDED);
  });

  it.each([
    ["the same person logged out and in again", [null, ANN]],
    ["someone else signed in", [OLIVE]],
  ])("Given a call on its way, when %s, then the call answers `session_ended`", async (_, next) => {
    answers(healthy, () => next.forEach(become));

    expect(await askHealth()).toMatchObject(ENDED);
  });

  it("Given a call that waits for its token, when someone else signs in first, then nothing is sent with their token and the call answers `session_ended`", async () => {
    const tokens = answers(healthy);

    const call = askHealth();
    become(OLIVE);

    expect(await call).toMatchObject(ENDED);
    expect(tokens).not.toContain("Bearer olive-1");
  });

  it("Given a call that waits for its token, when its person logs out first, then it goes out with no token and the call answers `session_ended`, not that 401", async () => {
    const tokens = answers(healthy);

    const call = askHealth();
    become(null);
    const answer = await call;

    expect(tokens).toEqual([null]);
    expect(answer).toMatchObject(ENDED);
    expect(answer).not.toHaveProperty("status");
  });

  it("Given a call on its way, when the person logs out and then a 401 for their token lands, then the call answers `session_ended`", async () => {
    answers(
      () => refusal(401, "token_invalid"),
      () => become(null),
    );

    const answer = await askHealth();

    expect(answer).toMatchObject(ENDED);
    expect(answer).not.toHaveProperty("status");
  });

  it("Given a call that finds no network, when the session ended, then the offline bar still hears of it", async () => {
    answers(
      () => {
        throw new TypeError("Network request failed");
      },
      () => become(null),
    );

    expect(await askHealth()).toMatchObject(ENDED);
    expect(offlineSignal.offline()).toBe(true);
  });
});

describe("an answer that is still given", () => {
  it("Given a 401 that ends the session, then the call still answers its 401", async () => {
    answers(() => refusal(401, "token_invalid"));

    const answer = await askHealth();

    expect(sessionStore.state().status).toBe("signed_out");
    expect(answer).toMatchObject({ ok: false, status: 401, error: { code: "token_invalid" } });
  });

  it("Given a call on its way, when only the token is refreshed, then the answer comes as it is", async () => {
    answers(healthy, () => become({ ...ANN, accessToken: "ann-2" }));

    expect(await askHealth()).toEqual({ ok: true, value: { status: "ok" } });
  });

  it("Given nobody signed in, when a person logs in during a call, then the answer comes as it is", async () => {
    become(null);
    answers(healthy, () => become(ANN), { isPublic: true });

    expect(await askHealth()).toEqual({ ok: true, value: { status: "ok" } });
  });

  it("Given the delete of the account on its way, when the session ends first, then its real answer comes, so the wipe is known to be owed", async () => {
    const value = { deletedAt: "2026-12-26T12:00:00Z", closedBusinessIds: [] };
    answers(
      () => json(200, value),
      () => become(null),
    );

    expect(await api.call(deleteMyAccount, { body: { code: "123456" } })).toEqual({
      ok: true,
      value,
    });
  });
});
