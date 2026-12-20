// B44 (spec 2026-12-19-0731-phone-password-login): the shared log in step both apps use. The
// contract route is `logInWithPassword`, so the step is `logIn` (one name per thing in the door).
// The phone's acceptance lines: apps/mobile/src/features/auth/password-log-in.test.ts.
import { describe, expect, it } from "vitest";
import type { ApiClient, ApiResult } from "../contract/client";
import type { RouteContract } from "../contract/route";
import { logIn } from "./index";

const SESSION = {
  accessToken: "access",
  refreshToken: "refresh",
  expiresAt: "2026-12-19T16:00:00Z",
};
const DEVICE = "0193b6a0-7c00-4000-8000-0000000000d1";

type Answer = ApiResult<unknown>;
const fail = (status: number | undefined, code: string) =>
  ({ ok: false, ...(status ? { status } : {}), error: { code, message: "m" } }) as Answer;

function fakeApi(answer: Answer = { ok: true, value: { session: SESSION } }) {
  const calls: { id: string; body: unknown }[] = [];
  const api = {
    call: (async (route: RouteContract, input: { body?: unknown }) => {
      calls.push({ id: route.id, body: input.body });
      return answer;
    }) as ApiClient["call"],
  };
  return { api, calls };
}

const adopter = (keeps = true) => ({ adoptSession: async () => keeps });

describe("logIn (B44)", () => {
  it("Given a name and a password, when logIn runs, then it sends the trimmed name, the password as typed and the device id, and hands the session over", async () => {
    const { api, calls } = fakeApi();

    const result = await logIn(api, adopter(), {
      name: "  Dani@Example.com ",
      password: " blue-van-keys-42",
      deviceId: DEVICE,
    });

    expect(result).toEqual({ kind: "signed_in" });
    expect(calls).toEqual([
      {
        id: "logInWithPassword",
        body: { name: "Dani@Example.com", password: " blue-van-keys-42", deviceId: DEVICE },
      },
    ]);
  });

  it("Given each answer, when logIn reads it, then login_failed is wrong, rate_limited is limited, no network is offline and the rest failed", async () => {
    const input = { name: "dani", password: "blue-van-keys-42", deviceId: null };
    const kinds = [];

    for (const answer of [
      fail(422, "login_failed"),
      fail(429, "rate_limited"),
      fail(503, "auth_unavailable"),
      fail(503, "database_busy"),
      fail(undefined, "service_unavailable"),
    ]) {
      kinds.push((await logIn(fakeApi(answer).api, adopter(), input)).kind);
    }
    kinds.push((await logIn(fakeApi().api, adopter(false), input)).kind);

    expect(kinds).toEqual(["wrong", "limited", "failed", "failed", "offline", "failed"]);
  });

  it("Given an empty name or password, when logIn runs, then no call is made and each empty field is named", async () => {
    const { api, calls } = fakeApi();

    const result = await logIn(api, adopter(), { name: "  ", password: "", deviceId: null });

    expect(result).toEqual({ kind: "invalid", empty: ["name", "password"] });
    expect(calls).toEqual([]);
  });
});
