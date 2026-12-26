// Spec: agent-os/specs/2026-12-19-0850-web-device-id (Password log in). The log in sends this
// browser's kept device id (B262) so the API can tell a new device. Fake API client and adopter.
// Assumed shape: `logIn(api, adopter, form, { remember?, deviceId? })` where `deviceId` is the
// `DeviceId` from `createDeviceId` (asked once per log in); null id means no `deviceId` key.
import { confirmPasswordReset, logInWithPassword } from "@jovi/shared";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { memoryStorage } from "../../../test/auth.fake";
import { t } from "../../i18n";
import { createDeviceId } from "./device-id";
import { deviceStorage } from "./device-storage";
import {
  askResetCode,
  linePlace,
  logIn,
  type ResetCodeStep,
  saveNewPassword,
} from "./password-steps";
import type { WebSessionAdopter } from "./supabase-auth-client";

const FORM = { name: "owner@example.com", password: "a-good-password-1" };
const SESSION = { accessToken: "access", refreshToken: "refresh", expiresIn: 3600 };
const KEPT = "0193b6a0-7c00-4000-8000-0000000000b1";
const OTHER = "0193b6a0-7c00-4000-8000-0000000000b2";

/** The API's public client: answers every log in with a session and keeps each body. */
function fakeApi() {
  const bodies: Record<string, unknown>[] = [];
  const api = {
    call: vi.fn(async (route: unknown, input: { body: Record<string, unknown> }) => {
      if (route === logInWithPassword) bodies.push(input.body);
      return { ok: true as const, value: { session: SESSION } };
    }),
  };
  return { api: api as unknown as Parameters<typeof logIn>[0], bodies };
}

/** Keeps the session in the tab, as supabase-js does; log out clears it. */
function fakeAdopter() {
  const adopter: WebSessionAdopter = {
    adoptSession: async () => {
      globalThis.sessionStorage.setItem("sb-test-auth-token", "session");
      return true;
    },
  };
  const logOut = () => globalThis.sessionStorage.removeItem("sb-test-auth-token");
  return { adopter, logOut };
}

/** This browser's device id, kept in the stubbed localStorage. */
const browserDeviceId = () =>
  createDeviceId(deviceStorage, vi.fn().mockReturnValueOnce(KEPT).mockReturnValue(OTHER));

beforeEach(() => {
  vi.stubGlobal("localStorage", memoryStorage());
  vi.stubGlobal("sessionStorage", memoryStorage());
});

afterEach(() => {
  vi.unstubAllGlobals();
  vi.restoreAllMocks();
});

describe("password log in with the web device id", () => {
  it("Given a first log in in this browser, when it is sent, then the logInWithPassword body carries the kept UUID as deviceId", async () => {
    const { api, bodies } = fakeApi();
    const { adopter } = fakeAdopter();

    await logIn(api, adopter, FORM, { deviceId: browserDeviceId() });

    expect(bodies).toEqual([{ name: FORM.name, password: FORM.password, deviceId: KEPT }]);
    expect(globalThis.localStorage.getItem("jovi.device-id")).toBe(KEPT);
  });

  it("Given a later log in in the same browser, when it is sent, then it carries the same deviceId", async () => {
    const { api, bodies } = fakeApi();
    const { adopter } = fakeAdopter();
    await logIn(api, adopter, FORM, { deviceId: browserDeviceId() });

    await logIn(api, adopter, FORM, { deviceId: browserDeviceId() });

    expect(bodies.map((body) => body.deviceId)).toEqual([KEPT, KEPT]);
  });

  it("Given the device id is null, when the person logs in, then the body has no deviceId key and the log in still signs in", async () => {
    const { api, bodies } = fakeApi();
    const { adopter } = fakeAdopter();
    const noId = { get: () => null };

    const next = await logIn(api, adopter, FORM, { deviceId: noId });

    expect(next).toEqual({ step: "signed_in" });
    expect(bodies).toHaveLength(1);
    expect(bodies[0]).not.toHaveProperty("deviceId");
  });

  // Spec: agent-os/specs/2026-12-26-1140-upload-time-limits (B696), "Words". Held before too.
  it("Given a right password and a session that can't be kept, then the web says \"We couldn't log you in. Try again.\", not that it was wrong", async () => {
    const { api, bodies } = fakeApi();
    const adopter = { adoptSession: async () => false };

    const next = await logIn(api, adopter, FORM, { deviceId: browserDeviceId() });

    expect(bodies).toHaveLength(1);
    expect(next).toEqual({ step: "password", error: "logIn.failed" });
    expect(t("logIn.failed")).toBe("We couldn't log you in. Try again.");
  });

  it("Given a log out, when the person logs in again in the same browser, then the same deviceId is sent", async () => {
    const { api, bodies } = fakeApi();
    const { adopter, logOut } = fakeAdopter();
    await logIn(api, adopter, FORM, { deviceId: browserDeviceId() });
    logOut();

    const next = await logIn(api, adopter, FORM, { deviceId: browserDeviceId() });

    expect(next).toEqual({ step: "signed_in" });
    expect(globalThis.sessionStorage.getItem("sb-test-auth-token")).toBe("session");
    expect(bodies.map((body) => body.deviceId)).toEqual([KEPT, KEPT]);
  });
});

// Spec: agent-os/specs/2026-12-19-1145-reset-device-id (B281). "Save and log in" sends the same
// kept id as the password log in. Assumed shape: `saveNewPassword(api, adopter, step, password,
// { deviceId })`, like `logIn` but required; null id means no `deviceId` key.
describe("reset log in with the web device id (B281)", () => {
  const CODE_STEP: ResetCodeStep = {
    step: "reset_code",
    name: FORM.name,
    sentAt: new Date("2026-12-19T15:00:00Z"),
    digits: "482917",
    codeError: false,
    error: null,
  };

  /** Like fakeApi, keeping the confirmPasswordReset bodies too. */
  function fakeResetApi() {
    const logIns: Record<string, unknown>[] = [];
    const resets: Record<string, unknown>[] = [];
    const api = {
      call: vi.fn(async (route: unknown, input: { body: Record<string, unknown> }) => {
        if (route === logInWithPassword) logIns.push(input.body);
        if (route === confirmPasswordReset) resets.push(input.body);
        return { ok: true as const, value: { session: SESSION } };
      }),
    };
    return { api: api as unknown as Parameters<typeof logIn>[0], logIns, resets };
  }

  // Spec: agent-os/specs/2026-12-26-1140-upload-time-limits (B696), "Words".
  it("Given a new password and a session that can't be kept, then the web says that the password is saved and to go back and log in", async () => {
    const { api } = fakeResetApi();
    const adopter = { adoptSession: async () => false };

    const step = await saveNewPassword(api, adopter, CODE_STEP, "red-truck-locks-77", {
      deviceId: browserDeviceId(),
    });

    expect(step).toEqual({ ...CODE_STEP, error: "logIn.useNewPassword" });
    expect(t("logIn.useNewPassword")).toBe(
      "Your password is saved, but we couldn't log you in. Go back and log in with it.",
    );
  });

  it("Given the web browser's kept id, when the person saves a new password, then the body carries the same deviceId its password log in sends", async () => {
    const { api, logIns, resets } = fakeResetApi();
    const { adopter } = fakeAdopter();
    const deviceId = browserDeviceId();
    await logIn(api, adopter, FORM, { deviceId });

    const next = await saveNewPassword(api, adopter, CODE_STEP, "red-truck-locks-77", {
      deviceId,
    });

    expect(next).toEqual({ step: "signed_in" });
    expect(logIns[0]?.deviceId).toBe(KEPT);
    expect(resets).toHaveLength(1);
    expect(resets[0]?.deviceId).toBe(KEPT);
  });

  it("Given the web device id is null, when the person saves a new password, then the body has no deviceId key", async () => {
    const { api, resets } = fakeResetApi();
    const { adopter } = fakeAdopter();
    const noId = { get: () => null };

    const next = await saveNewPassword(api, adopter, CODE_STEP, "red-truck-locks-77", {
      deviceId: noId,
    });

    expect(next).toEqual({ step: "signed_in" });
    expect(resets).toHaveLength(1);
    expect(resets[0]).not.toHaveProperty("deviceId");
  });
});

// Spec: agent-os/specs/2026-12-22-2330-log-in-v4
describe("linePlace (B449)", () => {
  it.each([
    ["logIn.password.nameMissing", "name"],
    ["logIn.password.passwordMissing", "password"],
    ["logIn.password.wrong", "password"],
    ["logIn.newPassword.leaked", "password"],
    ["logIn.limited", "form"],
    ["logIn.reset.wrongCode", "form"],
    [null, "form"],
  ] as const)("Given the line %s, then it shows at the %s", (line, place) => {
    expect(linePlace(line)).toBe(place);
  });
});

// Spec: agent-os/specs/2026-12-24-0911-odd-characters-last (B595): the login name.
describe("odd characters in the login name (B595)", () => {
  it("Given a login name with an odd character, when the person logs in, asks for a reset code or saves a new password, then the name sent is clean", async () => {
    const { api } = fakeApi();
    const { adopter } = fakeAdopter();
    const name = " sam\tlee \ud83d";
    const step: ResetCodeStep = {
      step: "reset_code",
      name,
      sentAt: new Date(),
      digits: "123456",
      codeError: false,
      error: null,
    };
    const deviceId = { get: () => null };

    await logIn(api, adopter, { ...FORM, name });
    await askResetCode(api, name, new Date());
    await saveNewPassword(api, adopter, step, "red-truck-locks-77", { deviceId });

    const sent = vi.mocked(api.call).mock.calls.map((call) => JSON.stringify(call[1]));
    expect(sent).toEqual(Array(3).fill(expect.stringContaining('"name":"sam lee"')));
  });

  it("Given a login name of odd characters only, when Log in or Email me a code is pressed, then nothing is sent and it says the name is missing", async () => {
    const { api } = fakeApi();
    const { adopter } = fakeAdopter();
    const name = "\u0007\ud83d";

    const loggedIn = await logIn(api, adopter, { ...FORM, name });
    const asked = await askResetCode(api, name, new Date());

    expect(api.call).not.toHaveBeenCalled();
    expect(loggedIn).toEqual({ step: "password", error: "logIn.password.nameMissing" });
    expect(asked).toEqual({ error: "logIn.password.nameMissing" });
  });
});
