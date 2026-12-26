// B132 (spec 2026-12-15-0510-login-without-sms): the phone's sign up and reset words and the
// in-memory draft between Create account / Forgot password and the code screens.
import {
  type ApiClient,
  type ApiResult,
  finishPasswordReset,
  type RouteContract,
} from "@jovi/shared";
import { afterEach, describe, expect, it, vi } from "vitest";
import { t } from "../../i18n";
import { createDeviceId } from "./device-id";
import type { DeviceStorage } from "./device-storage";
import { createEmailLoginDraft } from "./email-login-draft";
import { askErrorKey, fieldErrorKeys, finishErrorKey, finishErrorPlace } from "./email-login-text";
import { createLogInForm } from "./log-in-form";

const details = {
  name: "Dani Levi",
  email: "dani@example.com",
  phone: null,
  password: "blue-van-keys-42",
};
const AT = new Date("2026-12-19T15:00:00Z");

describe("Create account and Email code words (B132)", () => {
  it("Given marked fields, when Create account shows them, then each field has its own line", () => {
    const keys = fieldErrorKeys({
      name: "required",
      email: "invalid",
      phone: "invalid",
      password: "too_short",
    });

    expect(Object.fromEntries(Object.entries(keys).map(([field, key]) => [field, t(key)]))).toEqual(
      {
        name: "Enter your name.",
        email: "Enter a valid email.",
        phone: "Enter a valid US phone number.",
        password: "Use at least 10 characters.",
      },
    );
  });

  it("Given a leaked password, when Create account marks it, then its line says to choose another", () => {
    const key = fieldErrorKeys({ password: "leaked" }).password;

    expect(key && t(key)).toBe("This password showed up in a data leak. Choose another one.");
  });

  it("Given the password is turned down on resend, then the code screen shows the password line", () => {
    const key = askErrorKey({ kind: "invalid", problems: { password: "leaked" } });

    expect(key && t(key)).toBe("This password showed up in a data leak. Choose another one.");
    expect(askErrorKey({ kind: "invalid" })).toBeNull();
  });

  it("Given a failed reset, when its line shows, then it sits under the field it is about", () => {
    expect(finishErrorPlace({ kind: "wrong_code" })).toBe("code");
    expect(finishErrorPlace({ kind: "password", problem: "leaked" })).toBe("password");
    expect(finishErrorPlace({ kind: "limited" })).toBe("form");
    expect(finishErrorPlace({ kind: "failed" })).toBe("form");
  });

  it("Given each failed step, when the screen shows it, then the line never says whether the email has an account", () => {
    const lines = [
      askErrorKey({ kind: "wait" }),
      askErrorKey({ kind: "limited" }),
      askErrorKey({ kind: "failed" }),
      finishErrorKey({ kind: "wrong_code" }),
      finishErrorKey({ kind: "password", problem: "leaked" }),
      finishErrorKey({ kind: "failed" }),
    ].map((key) => (key ? t(key) : ""));

    expect(askErrorKey({ kind: "sent", sentAt: AT })).toBeNull();
    expect(finishErrorKey({ kind: "signed_in" })).toBeNull();
    for (const line of lines) {
      expect(line).not.toBe("");
      expect(line).not.toMatch(/account|registered|unknown|no such/i);
    }
  });
});

// Spec: agent-os/specs/2026-12-26-1140-upload-time-limits (B696), "Words".
describe("A session that can't be kept (B696)", () => {
  it("Given a new account or a new password and a session that can't be kept, then the phone says that the password is saved and to go back and log in", () => {
    const key = finishErrorKey({ kind: "log_in_next" });

    expect(key && t(key)).toBe(
      "Your password is saved, but we couldn't log you in. Go back and log in with it.",
    );
    expect(finishErrorPlace({ kind: "log_in_next" })).toBe("form");
  });
});

describe("Sign up and reset draft (B132)", () => {
  it("Given a sign up draft, when the reset screen reads it, then it gets nothing; when cleared, then the password is gone", () => {
    const draft = createEmailLoginDraft();
    draft.set({ kind: "sign_up", details, sentAt: AT });

    expect(draft.read("sign_up")?.details.password).toBe("blue-van-keys-42");
    expect(draft.read("reset")).toBeNull();
    draft.clear();
    expect(draft.read("sign_up")).toBeNull();
  });

  it("Given a reset draft, when a code is sent again, then the timer starts from the new time", () => {
    const draft = createEmailLoginDraft();
    draft.set({ kind: "reset", name: "dani@example.com", sentAt: AT });
    const later = new Date(AT.getTime() + 31_000);

    draft.resent(later);

    expect(draft.read("reset")).toEqual({ kind: "reset", name: "dani@example.com", sentAt: later });
  });
});

// B281 (spec 2026-12-19-1145-reset-device-id): New password sends the install's id like Log in.
// Hooks don't load in node: the hooks are checked on disk to take the one `deviceId` from
// app-auth, and the steps they run (createLogInForm, finishPasswordReset) are run here.
describe("Reset log in device id (B281)", () => {
  // The app has no @types/node, so type just the fs call we use.
  const fs = (
    globalThis as unknown as { process: { getBuiltinModule(id: string): unknown } }
  ).process.getBuiltinModule("node:fs") as { readFileSync(path: URL, encoding: "utf8"): string };
  const hookSource = (file: string) =>
    fs.readFileSync(new URL(`./hooks/${file}`, import.meta.url), "utf8");
  const takesAppDeviceId = /import\s*\{[^}]*\bdeviceId\b[^}]*\}\s*from\s*"\.\.\/app-auth"/;
  const SESSION = {
    accessToken: "access",
    refreshToken: "refresh",
    expiresAt: "2026-12-19T16:00:00Z",
  };
  const NEW_PASSWORD = "red-truck-locks-77";

  function fakeApi() {
    const calls: { id: string; body: Record<string, unknown> }[] = [];
    const api = {
      call: (async (route: RouteContract, input: { body?: Record<string, unknown> }) => {
        calls.push({ id: route.id, body: input.body ?? {} });
        return { ok: true, value: { session: SESSION } } as ApiResult<unknown>;
      }) as ApiClient["call"],
    };
    return { api, calls };
  }

  function fakeAdopter() {
    const adopted: { accessToken: string; refreshToken: string }[] = [];
    return {
      adopted,
      adoptSession: async (tokens: { accessToken: string; refreshToken: string }) => {
        adopted.push(tokens);
        return true;
      },
    };
  }

  function fakeStorage(fails = false): DeviceStorage {
    const items = new Map<string, string>();
    return {
      async getItem(key) {
        if (fails) throw new Error("keychain locked");
        return items.get(key) ?? null;
      },
      async setItem(key, value) {
        if (fails) throw new Error("keychain locked");
        items.set(key, value);
      },
      async removeItem(key) {
        items.delete(key);
      },
    };
  }

  afterEach(() => {
    vi.restoreAllMocks();
  });

  it("Given the phone's kept id, when the person saves a new password, then the body carries the same deviceId its password log in sends", async () => {
    const { api, calls } = fakeApi();
    const adopter = fakeAdopter();
    const deviceId = createDeviceId(fakeStorage(), () => globalThis.crypto.randomUUID());
    const form = createLogInForm({ api, adopter, deviceId });
    form.change("name", "dani@example.com");
    form.change("password", "blue-van-keys-42");
    await form.submit();

    const result = await finishPasswordReset(api, adopter, {
      name: "dani@example.com",
      code: "482917",
      password: NEW_PASSWORD,
      deviceId: await deviceId.get(),
    });

    const sentByLogIn = calls.find((call) => call.id === "logInWithPassword")?.body.deviceId;
    const sentByReset = calls.find((call) => call.id === "confirmPasswordReset")?.body.deviceId;
    expect(result).toEqual({ kind: "signed_in" });
    expect(sentByLogIn).toEqual(expect.any(String));
    expect(sentByReset).toBe(sentByLogIn);
    expect(hookSource("use-log-in.ts")).toMatch(takesAppDeviceId);
    expect(hookSource("use-new-password.ts")).toMatch(takesAppDeviceId);
  });

  it("Given the phone's device storage fails, when the person saves a new password, then it is sent without a deviceId and still signs in", async () => {
    vi.spyOn(console, "warn").mockImplementation(() => undefined);
    const { api, calls } = fakeApi();
    const adopter = fakeAdopter();
    const deviceId = createDeviceId(fakeStorage(true), () => globalThis.crypto.randomUUID());

    const result = await finishPasswordReset(api, adopter, {
      name: "dani@example.com",
      code: "482917",
      password: NEW_PASSWORD,
      deviceId: await deviceId.get(),
    });

    expect(result).toEqual({ kind: "signed_in" });
    expect(calls).toHaveLength(1);
    expect(calls[0]?.body).not.toHaveProperty("deviceId");
    expect(adopter.adopted).toHaveLength(1);
  });
});
