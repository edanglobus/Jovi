// Spec: agent-os/specs/2026-12-19-0731-phone-password-login (B44): Welcome and the flag, Log in,
// device id. Screens don't load in node, so their logic lives in plain .ts files tested here
// (welcome.ts, log-in-form.ts, device-id.ts); route files are checked on disk.
import {
  type ApiClient,
  type ApiResult,
  type AuthClient,
  type AuthSession,
  createSessionStore,
  parseAppConfig,
  passwordLogin,
  type RouteContract,
} from "@jovi/shared";
import { afterEach, describe, expect, it, vi } from "vitest";
import { createDeviceId } from "./device-id";
import type { DeviceStorage } from "./device-storage";
import { createLogInForm } from "./log-in-form";
import { screenFor } from "./shell-screen";
import { welcomeButtons } from "./welcome";

// The app has no @types/node, so type just the fs call we use.
interface Fs {
  existsSync(path: URL): boolean;
}
const nodeProcess = (
  globalThis as unknown as {
    process: { getBuiltinModule(id: string): unknown; env: Record<string, string | undefined> };
  }
).process;
const fs = nodeProcess.getBuiltinModule("node:fs") as Fs;
const appDir = new URL("../../app/", import.meta.url);
const routeFile = (path: string) => fs.existsSync(new URL(path, appDir));

const PASSWORD = "blue-van-keys-42";
const SESSION = {
  accessToken: "access",
  refreshToken: "refresh",
  expiresAt: "2026-12-19T16:00:00Z",
};
const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-4[0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/;
const randomUUID = () => globalThis.crypto.randomUUID();

type Answer = ApiResult<unknown>;
const fail = (status: number | undefined, code: string) =>
  ({ ok: false, ...(status ? { status } : {}), error: { code, message: "m" } }) as Answer;
const signedIn: Answer = { ok: true, value: { session: SESSION } };

/** A fake API: answers in turn (the last one repeats), every call kept. */
function fakeApi(...answers: Answer[]) {
  const calls: { id: string; body: Record<string, unknown> }[] = [];
  const api = {
    call: (async (route: RouteContract, input: { body?: Record<string, unknown> }) => {
      calls.push({ id: route.id, body: input.body ?? {} });
      return answers[Math.min(calls.length - 1, answers.length - 1)] ?? signedIn;
    }) as ApiClient["call"],
  };
  return { api, calls };
}

/** Auth with the session the adopter hands it, so the session store opens the tabs. */
function fakeAuth() {
  let session: AuthSession | null = null;
  const listeners = new Set<(session: AuthSession | null) => void>();
  const auth: AuthClient = {
    sendCode: async () => ({ ok: false, error: "send_failed" }) as never,
    verifyCode: async () => ({ ok: false, error: "verify_failed" }) as never,
    getSession: async () => session,
    onSessionChange(listener) {
      listeners.add(listener);
      return () => listeners.delete(listener);
    },
    signOut: async () => {
      session = null;
    },
  };
  const adopted: { accessToken: string; refreshToken: string }[] = [];
  const adopter = {
    adopted,
    async adoptSession(tokens: { accessToken: string; refreshToken: string }) {
      adopted.push(tokens);
      session = { accessToken: tokens.accessToken, userId: "user-1" };
      for (const listener of listeners) listener(session);
      return true;
    },
  };
  return { auth, adopter };
}

function fakeStorage(fails = false) {
  const items = new Map<string, string>();
  const storage: DeviceStorage = {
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
  return { storage, items };
}

function setUp(answers: Answer[] = [signedIn], storage = fakeStorage()) {
  const { api, calls } = fakeApi(...answers);
  const { auth, adopter } = fakeAuth();
  const store = createSessionStore(auth);
  const form = createLogInForm({
    api,
    adopter,
    deviceId: createDeviceId(storage.storage, randomUUID),
  });
  return { form, calls, store, adopter, storage };
}

async function typeAndLogIn(form: ReturnType<typeof createLogInForm>, name: string) {
  form.change("name", name);
  form.change("password", PASSWORD);
  await form.submit();
}

const field = (form: ReturnType<typeof createLogInForm>, key: "name" | "password") =>
  form.view().fields.find((f) => f.key === key);

afterEach(() => {
  vi.restoreAllMocks();
  vi.unstubAllEnvs();
  vi.resetModules();
});

describe("Welcome and the flag (B44)", () => {
  it("Given `EXPO_PUBLIC_EMAIL_LOGIN` is not set, when the phone app reads its config, then `passwordLogin` is on", async () => {
    delete nodeProcess.env.EXPO_PUBLIC_EMAIL_LOGIN;

    const { config } = await import("../../config");

    expect(passwordLogin(config)).toBe(true);
  });

  it("Given `EXPO_PUBLIC_EMAIL_LOGIN` is empty (as in .env.example), when the phone app reads its config, then `passwordLogin` is on", async () => {
    vi.stubEnv("EXPO_PUBLIC_EMAIL_LOGIN", "");

    const { config } = await import("../../config");

    expect(passwordLogin(config)).toBe(true);
  });

  it('Given `EXPO_PUBLIC_EMAIL_LOGIN` is "off", when Welcome shows, then only "Create account" is shown', () => {
    const config = parseAppConfig({ EXPO_PUBLIC_EMAIL_LOGIN: "off" });

    const buttons = welcomeButtons(config);

    expect(buttons.map((b) => [b.label, b.variant])).toEqual([["Create account", "primary"]]);
  });

  it('Given `passwordLogin` is on, when Welcome shows, then "Log in" is the main button and "Create account" the second', () => {
    const config = parseAppConfig({ EXPO_PUBLIC_EMAIL_LOGIN: "on" });

    const buttons = welcomeButtons(config);

    expect(buttons.map((b) => [b.label, b.variant])).toEqual([
      ["Log in", "primary"],
      ["Create account", "secondary"],
    ]);
  });

  it('Given Welcome, when "Log in" is tapped, then the Log in screen opens', () => {
    const config = parseAppConfig({ EXPO_PUBLIC_EMAIL_LOGIN: "on" });

    const logIn = welcomeButtons(config).find((b) => b.label === "Log in");

    expect(logIn?.href).toBe("/log-in");
    expect(routeFile("(auth)/log-in.tsx")).toBe(true);
  });
});

describe("Log in (B44)", () => {
  it('Given the Log in screen, when it shows, then it has "Welcome back", one "Email or username" field, a "Password" field, "Forgot password?" and "Log in"', () => {
    const { form } = setUp();

    const view = form.view();

    expect(view.title).toBe("Welcome back");
    expect(view.fields.map((f) => [f.key, f.label])).toEqual([
      ["name", "Email or username"],
      ["password", "Password"],
    ]);
    expect(view.forgotPassword.label).toBe("Forgot password?");
    expect(view.button).toEqual({ label: "Log in", sending: false });
    expect(view.message).toBeNull();
  });

  it('Given an empty email or username or an empty password, when "Log in" is tapped, then no call is made and the empty field is marked', async () => {
    const noName = setUp();
    const noPassword = setUp();
    noName.form.change("name", "   ");
    noName.form.change("password", PASSWORD);
    noPassword.form.change("name", "dani@example.com");

    await noName.form.submit();
    await noPassword.form.submit();

    expect(noName.calls).toEqual([]);
    expect(noPassword.calls).toEqual([]);
    expect(field(noName.form, "name")?.marked).toBe(true);
    expect(field(noName.form, "password")?.marked).toBe(false);
    expect(field(noPassword.form, "name")?.marked).toBe(false);
    expect(field(noPassword.form, "password")?.marked).toBe(true);
  });

  it('Given a right email and password, when "Log in" is tapped, then `POST /auth/password-logins` gets the trimmed name and the password, and the session opens the tabs', async () => {
    const { form, calls, store, adopter } = setUp();
    await store.start();

    await typeAndLogIn(form, "  dani@example.com ");

    expect(calls).toHaveLength(1);
    expect(calls[0]?.id).toBe("logInWithPassword");
    expect(calls[0]?.body).toMatchObject({ name: "dani@example.com", password: PASSWORD });
    expect(adopter.adopted).toEqual([{ accessToken: "access", refreshToken: "refresh" }]);
    expect(screenFor(store.state())).toBe("tabs");
  });

  it('Given a right username and password, when "Log in" is tapped, then the person is logged in the same way', async () => {
    const { form, calls, store } = setUp();
    await store.start();

    await typeAndLogIn(form, " dani.levi ");

    expect(calls[0]?.body).toMatchObject({ name: "dani.levi", password: PASSWORD });
    expect(screenFor(store.state())).toBe("tabs");
    expect(form.view().message).toBeNull();
  });

  // Spec: agent-os/specs/2026-12-26-1140-upload-time-limits (B696), "Words". Held before too.
  it("Given a right password and a session that can't be kept, then the phone says \"We couldn't log you in. Try again.\", not that it was wrong", async () => {
    const form = createLogInForm({
      api: fakeApi(signedIn).api,
      adopter: { adoptSession: async () => false },
      deviceId: createDeviceId(fakeStorage().storage, randomUUID),
    });

    await typeAndLogIn(form, "dani@example.com");

    expect(form.view().message).toBe("We couldn't log you in. Try again.");
    expect(form.view().fields.some((one) => one.marked)).toBe(false);
  });

  it('Given a wrong password, an unknown name or a locked name, when the answer is `login_failed`, then both fields are marked and the same one message "That didn\'t work. Check what you typed and try again." shows', async () => {
    const shown = [];

    for (const name of ["dani@example.com", "nobody@example.com", "locked.name"]) {
      const { form } = setUp([fail(422, "login_failed")]);
      await typeAndLogIn(form, name);
      shown.push({
        message: form.view().message,
        marked: form.view().fields.map((f) => f.marked),
      });
    }

    expect(shown).toEqual(
      Array(3).fill({
        message: "That didn't work. Check what you typed and try again.",
        marked: [true, true],
      }),
    );
  });

  it('Given a `login_failed` answer, when the error shows, then it never says "locked" or which field was wrong, and "Forgot password?" is offered the same way', async () => {
    const { form } = setUp([fail(422, "login_failed")]);
    const before = form.view().forgotPassword;

    await typeAndLogIn(form, "dani@example.com");

    const text = JSON.stringify(form.view());
    expect(text).not.toMatch(/locked|lockout|wrong password|unknown|no account/i);
    expect(form.view().message ?? "").not.toMatch(/password|email|username/i);
    expect(form.view().forgotPassword).toEqual(before);
  });

  it("Given a `rate_limited` answer, when it shows, then a wait-and-try-again message shows that names no account", async () => {
    const { form } = setUp([fail(429, "rate_limited")]);

    await typeAndLogIn(form, "dani@example.com");

    const message = form.view().message ?? "";
    expect(message).toMatch(/wait/i);
    expect(message).toMatch(/try again/i);
    expect(message).not.toMatch(/dani|account|locked|email|username/i);
  });

  it("Given an `auth_unavailable` or `database_busy` answer, when it shows, then a try-again message shows and both fields keep what was typed", async () => {
    for (const code of ["auth_unavailable", "database_busy"]) {
      const { form } = setUp([fail(503, code)]);

      await typeAndLogIn(form, "dani@example.com");

      expect(form.view().message ?? "").toMatch(/try again/i);
      expect(form.view().message).not.toBe("That didn't work. Check what you typed and try again.");
      expect(form.view().fields.map((f) => f.value)).toEqual(["dani@example.com", PASSWORD]);
    }
  });

  it('Given no network, when "Log in" is tapped, then the no-connection message shows and the fields keep what was typed', async () => {
    const { form, store } = setUp([fail(undefined, "service_unavailable")]);
    await store.start();

    await typeAndLogIn(form, "dani@example.com");

    expect(form.view().message ?? "").toMatch(/no connection/i);
    expect(form.view().fields.map((f) => f.value)).toEqual(["dani@example.com", PASSWORD]);
    expect(screenFor(store.state())).toBe("welcome");
  });

  it('Given a log in in flight, when "Log in" is tapped again, then no second call is made', async () => {
    let answer: (value: Answer) => void = () => undefined;
    const calls: unknown[] = [];
    const api = {
      call: ((_route: RouteContract, input: unknown) => {
        calls.push(input);
        return new Promise<Answer>((resolve) => {
          answer = resolve;
        });
      }) as ApiClient["call"],
    };
    const form = createLogInForm({
      api,
      adopter: fakeAuth().adopter,
      deviceId: createDeviceId(fakeStorage().storage, randomUUID),
    });
    form.change("name", "dani@example.com");
    form.change("password", PASSWORD);

    const first = form.submit();
    await new Promise((resolve) => setTimeout(resolve, 0));
    const sendingWhileInFlight = form.view().button.sending;
    await form.submit();
    answer(signedIn);
    await first;

    expect(calls).toHaveLength(1);
    expect(sendingWhileInFlight).toBe(true);
  });

  it("Given the log in call throws, when it ends, then the button stops sending and the try-again message shows", async () => {
    const api = {
      call: (async () => {
        throw new Error("boom");
      }) as ApiClient["call"],
    };
    vi.spyOn(console, "warn").mockImplementation(() => undefined);
    const form = createLogInForm({
      api,
      adopter: fakeAuth().adopter,
      deviceId: createDeviceId(fakeStorage().storage, randomUUID),
    });
    form.change("name", "dani@example.com");
    form.change("password", PASSWORD);

    await form.submit();

    expect(form.view().button.sending).toBe(false);
    expect(form.view().message ?? "").toMatch(/try again/i);
  });

  it("Given a log in that succeeds, is refused or is rate limited, when the answer comes back, then the typed password is cleared from the form", async () => {
    for (const answer of [signedIn, fail(422, "login_failed"), fail(429, "rate_limited")]) {
      const { form } = setUp([answer]);

      await typeAndLogIn(form, "dani@example.com");

      expect(field(form, "password")?.value).toBe("");
      expect(field(form, "name")?.value).toBe("dani@example.com");
    }
  });

  it('Given the Log in screen, when "Forgot password?" is tapped, then the Forgot password screen opens', () => {
    const { form } = setUp();

    const link = form.view().forgotPassword;

    expect(link.href).toBe("/forgot-password");
    expect(routeFile("(auth)/forgot-password.tsx")).toBe(true);
  });

  it("Given a log in, when it succeeds or fails, then the password is never put in route params, device storage or logs", async () => {
    const logs: unknown[] = [];
    for (const level of ["log", "info", "warn", "error", "debug"] as const) {
      vi.spyOn(console, level).mockImplementation((...args: unknown[]) => {
        logs.push(...args);
      });
    }
    const runs = [
      setUp([signedIn]),
      setUp([fail(422, "login_failed")]),
      setUp([fail(503, "auth_unavailable")]),
    ];

    for (const run of runs) await typeAndLogIn(run.form, "dani@example.com");

    for (const run of runs) {
      expect([...run.storage.items.values()].join(" ")).not.toContain(PASSWORD);
      // The only way out of Log in is a plain path: nothing typed rides along.
      expect(run.form.view().forgotPassword.href).toBe("/forgot-password");
    }
    expect(JSON.stringify(logs)).not.toContain(PASSWORD);
    expect(runs[0]?.calls).toHaveLength(1);
  });
});

describe("Device id (B262)", () => {
  it("Given a first log in on this install, when it is sent, then it carries a random UUID `deviceId` that is kept in device storage", async () => {
    const { form, calls, storage } = setUp();

    await typeAndLogIn(form, "dani@example.com");

    const deviceId = calls[0]?.body.deviceId;
    expect(deviceId).toMatch(UUID);
    expect([...storage.items.values()]).toContain(deviceId);
  });

  it("Given a later log in on the same install, when it is sent, then it carries the same `deviceId`", async () => {
    const storage = fakeStorage();
    const first = setUp([signedIn], storage);
    await typeAndLogIn(first.form, "dani@example.com");

    // The app opened again: a new form and device id over the same storage.
    const later = setUp([signedIn], storage);
    await typeAndLogIn(later.form, "dani@example.com");

    expect(first.calls[0]?.body.deviceId).toMatch(UUID);
    expect(later.calls[0]?.body.deviceId).toBe(first.calls[0]?.body.deviceId);
  });

  it("Given device storage fails, when the person logs in, then the log in is sent without a `deviceId` and still works", async () => {
    const warn = vi.spyOn(console, "warn").mockImplementation(() => undefined);
    const { form, calls, store } = setUp([signedIn], fakeStorage(true));
    await store.start();

    await typeAndLogIn(form, "dani@example.com");

    expect(warn).toHaveBeenCalledWith("device id storage failed", "Error");
    expect(JSON.stringify(warn.mock.calls)).not.toMatch(UUID);
    expect(calls).toHaveLength(1);
    expect(calls[0]?.body).not.toHaveProperty("deviceId");
    expect(screenFor(store.state())).toBe("tabs");
  });
});
