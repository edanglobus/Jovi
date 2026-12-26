// Spec: agent-os/specs/2026-12-23-1431-phone-auth-client (B530): the phone loads only Supabase's auth
// client. The old client (all of supabase-js) runs next to ours on the phone's own session storage
// and a fake server. A difference in what is saved would log everyone out.
import type { PhoneE164 } from "@jovi/shared";
import { createClient } from "@supabase/supabase-js";
import * as SecureStore from "expo-secure-store";
import { AppState } from "react-native";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { createChunkedStorage } from "./chunked-storage";
import { createSupabaseAuthClient } from "./supabase-auth-client";

const phone = vi.hoisted(() => {
  // Before any import: supabase-js reads it once, when it loads.
  Object.defineProperty(globalThis, "navigator", {
    value: { product: "ReactNative" },
    configurable: true,
  });
  return {
    keychain: new Map<string, string>(),
    appStateListeners: new Set<(state: string) => void>(),
    /** The error every keychain read throws, or null. */
    readFail: null as Error | null,
    /** The `fetch` our client gave auth-js last. */
    authFetch: undefined as typeof fetch | undefined,
  };
});
vi.mock("@supabase/auth-js", async (importOriginal) => {
  const real = await importOriginal<typeof import("@supabase/auth-js")>();
  class AuthClient extends real.AuthClient {
    constructor(options: ConstructorParameters<typeof real.AuthClient>[0]) {
      super(options);
      phone.authFetch = options.fetch as typeof fetch;
    }
  }
  return { ...real, AuthClient };
});
vi.mock("expo-secure-store", () => ({
  getItemAsync: async (key: string) => {
    if (phone.readFail !== null) throw phone.readFail;
    return phone.keychain.get(key) ?? null;
  },
  setItemAsync: async (key: string, value: string) => void phone.keychain.set(key, value),
  deleteItemAsync: async (key: string) => void phone.keychain.delete(key),
}));
vi.mock("react-native", () => ({
  AppState: {
    addEventListener: (_event: string, listener: (state: string) => void) => {
      phone.appStateListeners.add(listener);
      return { remove: () => phone.appStateListeners.delete(listener) };
    },
  },
}));

const URL_HOSTED = "https://project.supabase.co";
const ADDRESSES = [
  URL_HOSTED,
  "  https://project.supabase.co/  ",
  "http://127.0.0.1:54321",
  "https://example.com/supabase",
];
const KEY = "sb_publishable_test";
const DANI = "0193b6a0-7c00-7000-8000-0000000000a1";
const PHONE = "+15125550123" as PhoneE164;
const CODE = "123456";
const NOW = new Date("2026-12-23T12:00:00Z");
const MINUTE = 60_000;
const HOUR = 60 * MINUTE;

const base64Url = (value: unknown) =>
  btoa(JSON.stringify(value)).replace(/\+/g, "-").replace(/\//g, "_").replace(/=+$/, "");

const user = { id: DANI, aud: "authenticated", phone: PHONE, created_at: "2026-12-01T00:00:00Z" };

/** Dani's tokens for the next hour. `name` tells one pair from another. */
function tokens(name: string) {
  const now = Math.floor(Date.now() / 1000);
  const claims = { sub: DANI, iat: now, exp: now + 3600, name };
  return {
    accessToken: `${base64Url({ alg: "HS256", typ: "JWT" })}.${base64Url(claims)}.c2ln`,
    refreshToken: `refresh-${name}`,
  };
}

interface SentRequest {
  address: string;
  method: string | undefined;
  headers: Record<string, string>;
  body: unknown;
}

/** Supabase's auth server: answers like the real one and keeps every request. */
function fakeServer() {
  const requests: SentRequest[] = [];
  let given = 0;
  const newSession = () => {
    given += 1;
    const { accessToken, refreshToken } = tokens(`server-${given}`);
    return {
      access_token: accessToken,
      refresh_token: refreshToken,
      token_type: "bearer",
      expires_in: 3600,
      expires_at: Math.floor(Date.now() / 1000) + 3600,
      user,
    };
  };
  const answer = (path: string): unknown => {
    if (path.endsWith("/verify") || path.endsWith("/token")) return newSession();
    return path.endsWith("/user") ? user : {};
  };
  vi.stubGlobal("fetch", async (input: string | URL | Request, init: RequestInit = {}) => {
    const address = input instanceof Request ? input.url : String(input);
    requests.push({
      address,
      method: init.method,
      headers: Object.fromEntries(new Headers(init.headers).entries()),
      body: typeof init.body === "string" ? JSON.parse(init.body) : init.body,
    });
    return new Response(JSON.stringify(answer(new URL(address).pathname)), {
      headers: { "content-type": "application/json" },
    });
  });
  return requests;
}

/** What the phone did before B530: all of supabase-js, with the phone's options. */
function startOldClient(url: string) {
  const { auth } = createClient(url, KEY, {
    auth: {
      storage: createChunkedStorage(SecureStore),
      autoRefreshToken: true,
      persistSession: true,
      detectSessionInUrl: false,
    },
  });
  AppState.addEventListener("change", (state) => {
    if (state === "active") auth.startAutoRefresh();
    else auth.stopAutoRefresh();
  });
  return {
    sendCode: (to: string) => auth.signInWithOtp({ phone: to }),
    verifyCode: (to: string, token: string) => auth.verifyOtp({ phone: to, token, type: "sms" }),
    adoptSession: (pair: { accessToken: string; refreshToken: string }) =>
      auth.setSession({ access_token: pair.accessToken, refresh_token: pair.refreshToken }),
    refreshSession: () => auth.refreshSession(),
    async getSession() {
      const { session } = (await auth.getSession()).data;
      return session && { accessToken: session.access_token, userId: session.user.id };
    },
    signOut: () => auth.signOut({ scope: "local" }),
  };
}
const startNewClient = (url: string) => createSupabaseAuthClient(url, KEY);
type StartClient = typeof startOldClient | typeof startNewClient;

/** Lets the client finish what it began by itself. setImmediate is not faked. */
async function settle() {
  for (let turn = 0; turn < 20; turn += 1) {
    await new Promise<void>((done) => setImmediate(() => done()));
  }
}

function changeAppState(state: "active" | "background") {
  for (const listener of phone.appStateListeners) listener(state);
}

/** The app is closed: its timers and listeners are gone, the keychain stays. */
function closeApp() {
  vi.clearAllTimers();
  phone.appStateListeners.clear();
}

/** Runs the same steps on a clean phone with a new server. */
async function onCleanPhone<T>(steps: (requests: SentRequest[]) => Promise<T>): Promise<T> {
  closeApp();
  phone.keychain.clear();
  vi.setSystemTime(NOW);
  return steps(fakeServer());
}

beforeEach(() => {
  vi.useFakeTimers({
    now: NOW,
    toFake: ["Date", "setTimeout", "clearTimeout", "setInterval", "clearInterval"],
  });
});

afterEach(() => {
  closeApp();
  phone.readFail = null;
  phone.keychain.clear();
  vi.unstubAllGlobals();
  vi.useRealTimers();
});

describe("Nobody is logged out (B530)", () => {
  it("Given a session the old client saved, when the app starts with the new client, then the same person is signed in with the same token and nothing is asked from the server", async () => {
    const requests = fakeServer();
    const saved = tokens("saved");
    await startOldClient(URL_HOSTED).adoptSession(saved);
    closeApp();
    requests.length = 0;

    const session = await startNewClient(URL_HOSTED).getSession();
    await settle();

    expect(session).toEqual({ accessToken: saved.accessToken, userId: DANI });
    expect(requests).toEqual([]);
  });

  it("Given a session the old client saved that has expired, when the app starts with the new client, then it refreshes with the saved refresh token and the person stays signed in", async () => {
    const requests = fakeServer();
    const saved = tokens("saved");
    await startOldClient(URL_HOSTED).adoptSession(saved);
    closeApp();
    requests.length = 0;
    vi.setSystemTime(NOW.getTime() + 2 * HOUR);

    const session = await startNewClient(URL_HOSTED).getSession();
    await settle();

    expect(requests.map(({ address, body }) => ({ address, body }))).toEqual([
      {
        address: `${URL_HOSTED}/auth/v1/token?grant_type=refresh_token`,
        body: { refresh_token: saved.refreshToken },
      },
    ]);
    expect(session?.userId).toBe(DANI);
    expect(session?.accessToken).not.toBe(saved.accessToken);
  });

  it("Given a session the new client saved, when the old client starts, then the same person is signed in", async () => {
    const requests = fakeServer();
    const saved = tokens("saved");
    await startNewClient(URL_HOSTED).adoptSession(saved);
    closeApp();
    requests.length = 0;

    const session = await startOldClient(URL_HOSTED).getSession();
    await settle();

    expect(session).toEqual({ accessToken: saved.accessToken, userId: DANI });
    expect(requests).toEqual([]);
  });

  it.each(ADDRESSES)(
    "Given a hosted address, one with spaces and a last `/`, a local one with a port and one with a path, when a session is saved, then the saved keys and values are the same as the old client's (%j)",
    async (url) => {
      const savedBy = (start: StartClient) =>
        onCleanPhone(async () => {
          await start(url).adoptSession(tokens("saved"));
          await settle();
          return Object.fromEntries(phone.keychain);
        });

      const before = await savedBy(startOldClient);
      const now = await savedBy(startNewClient);

      expect(Object.keys(before)).not.toEqual([]);
      expect(now).toEqual(before);
    },
  );

  it.each(ADDRESSES)(
    "Given the same address and key, when a code is asked for and typed, a session is adopted and refreshed, and the person logs out, then every request has the same address, method, headers and body as the old client's (%j)",
    async (url) => {
      const sentBy = (start: StartClient) =>
        onCleanPhone(async (requests) => {
          const client = start(url);
          await client.sendCode(PHONE);
          await client.verifyCode(PHONE, CODE);
          await client.adoptSession(tokens("adopted"));
          await client.refreshSession();
          await client.signOut();
          await settle();
          return requests;
        });

      const before = await sentBy(startOldClient);
      const now = await sentBy(startNewClient);

      expect(before.map(({ address }) => new URL(address).pathname.split("/").at(-1))).toEqual([
        "otp",
        "verify",
        "user",
        "token",
        "logout",
      ]);
      expect(before[0]?.headers["x-client-info"]).toMatch(/; framework=react-native$/);
      expect(now).toEqual(before);
    },
  );

  it("Given a signed-in person, when the app goes to the back and to the front again, then token refresh stops and starts as before", async () => {
    const refreshesOf = (start: StartClient) =>
      onCleanPhone(async (requests) => {
        const refreshesAfter = async (time: number) => {
          requests.length = 0;
          await vi.advanceTimersByTimeAsync(time);
          await settle();
          return requests.filter(({ address }) => address.includes("grant_type=refresh_token"))
            .length;
        };
        await start(URL_HOSTED).adoptSession(tokens("saved"));
        await settle();
        const inFront = await refreshesAfter(59 * MINUTE + 30_000);
        changeAppState("background");
        await settle();
        const inBack = await refreshesAfter(3 * HOUR);
        changeAppState("active");
        await settle();
        const inFrontAgain = await refreshesAfter(MINUTE);
        return { inFront, inBack, inFrontAgain };
      });

    const before = await refreshesOf(startOldClient);
    const now = await refreshesOf(startNewClient);

    expect(now).toEqual({ inFront: 1, inBack: 0, inFrontAgain: 1 });
    expect(now).toEqual(before);
  });
});

// Spec: agent-os/specs/2026-12-23-2110-push-stops-dead-session: only a session that is gone from
// the phone stops its pushes.
describe("Is a session still saved (B512)", () => {
  /** How Supabase answers a refresh; "works" leaves it to fakeServer. */
  type Refresh = "works" | "refused" | "no network" | 500 | 503;

  /** Dani's session is saved and expired, the app is closed. Then every refresh gets `first`. */
  async function expiredSession(first: Refresh) {
    const server = { refresh: first };
    const requests = fakeServer();
    const answered = globalThis.fetch;
    vi.stubGlobal("fetch", async (input: string | URL | Request, init?: RequestInit) => {
      const isRefresh = String(input).includes("grant_type=refresh_token");
      if (!isRefresh || server.refresh === "works") return answered(input, init);
      if (server.refresh === "no network") throw new TypeError("Network request failed");
      const [status, code] =
        server.refresh === "refused" ? [400, "refresh_token_not_found"] : [server.refresh, "down"];
      return new Response(JSON.stringify({ code: status, error_code: code, msg: code }), {
        status: Number(status),
        headers: { "content-type": "application/json" },
      });
    });
    await startNewClient(URL_HOSTED).adoptSession(tokens("saved"));
    await settle();
    closeApp();
    vi.setSystemTime(NOW.getTime() + 2 * HOUR);
    return { server, requests };
  }

  /** Opens the app and waits until the client gave up its retries (30 s). */
  async function openApp() {
    const client = startNewClient(URL_HOSTED);
    const people: (string | null)[] = [];
    client.onSessionChange((session) => people.push(session?.userId ?? null));
    const reading = client.getSession();
    await passTime(MINUTE);
    return { client, people, session: await reading };
  }

  /** Time passes in small steps, so work between two timers gets done. */
  async function passTime(time: number) {
    for (let passed = 0; passed < time; passed += 1000) {
      await vi.advanceTimersByTimeAsync(1000);
      await settle();
    }
  }

  it("Given a saved session whose refresh Supabase refuses, when the app opens, then no session is saved on the phone", async () => {
    await expiredSession("refused");

    const { client, session } = await openApp();

    expect(session).toBeNull();
    expect(await client.hasSavedSession()).toBe(false);
    expect(phone.keychain.size).toBe(0);
  });

  it.each(["no network", 500, 503] as const)(
    "Given a saved session and no network or a 5xx, when the app opens, then the session is still saved; when a later refresh is refused, it is gone then; when it works, it is still saved (%s)",
    async (problem) => {
      const later = async (next: Refresh) => {
        phone.keychain.clear();
        vi.setSystemTime(NOW);
        const { server } = await expiredSession(problem);
        const { client, people, session } = await openApp();
        const savedAtOpen = await client.hasSavedSession();
        server.refresh = next;
        await passTime(3 * MINUTE);
        const answer = {
          session,
          savedAtOpen,
          savedLater: await client.hasSavedSession(),
          lastPerson: people.at(-1),
        };
        closeApp();
        return answer;
      };

      const refused = await later("refused");
      const works = await later("works");

      const atOpen = { session: null, savedAtOpen: true };
      expect(refused).toEqual({ ...atOpen, savedLater: false, lastPerson: null });
      expect(works).toEqual({ ...atOpen, savedLater: true, lastPerson: DANI });
    },
  );

  it("Given no saved session (never logged in), when the app opens, then the answer is no and nothing is asked from the server", async () => {
    const requests = fakeServer();

    const saved = await startNewClient(URL_HOSTED).hasSavedSession();

    expect(saved).toBe(false);
    expect(requests).toEqual([]);
  });

  it.each(ADDRESSES)(
    "Given a session the client saved under its own name, when the app opens, then the answer is yes (%j)",
    async (url) => {
      fakeServer();
      await startNewClient(url).adoptSession(tokens("saved"));
      closeApp();

      expect(await startNewClient(url).hasSavedSession()).toBe(true);
    },
  );

  it("Given reading the saved session fails, when the app opens, then the question fails too: it never says no", async () => {
    fakeServer();
    const client = startNewClient(URL_HOSTED);
    await settle();
    phone.readFail = new TypeError("keychain is locked");

    const answer = await client.hasSavedSession().catch((error: unknown) => error);

    expect(answer).toBe(phone.readFail);
  });
});

// Spec: agent-os/specs/2026-12-26-1140-upload-time-limits (B696), "Supabase calls".
describe("A call that hangs (B696)", () => {
  const LIMIT_MS = 30_000;

  /**
   * Dani is signed in unless `isNew`. Then calls to `path` wait `waitMs` (default: for ever), or with
   * `noBody` answer at once with a body that never ends: Expo's fetch answers at the headers.
   */
  async function hanging(
    path: string,
    { isNew = false, waitMs = Number.POSITIVE_INFINITY, noBody = false } = {},
  ) {
    fakeServer();
    const client = startNewClient(URL_HOSTED);
    if (!isNew) await client.adoptSession(tokens("saved"));
    await settle();
    const people: (string | null)[] = [];
    client.onSessionChange((session) => people.push(session?.userId ?? null));
    await settle();
    people.length = 0;
    const answered = globalThis.fetch;
    const held = { isOn: true, signals: [] as (AbortSignal | null | undefined)[] };
    vi.stubGlobal("fetch", async (input: string, init?: RequestInit) => {
      if (held.isOn && new URL(input).pathname.endsWith(`/${path}`)) {
        held.signals.push(init?.signal);
        if (noBody) return new Response(new ReadableStream());
        await new Promise<void>((done) => {
          if (Number.isFinite(waitMs)) setTimeout(done, waitMs);
        });
      }
      return answered(input, init);
    });
    return { client, held, people };
  }

  /** What a call came to after `time`; "waits" when it is still on its way. */
  async function endAfter<T>(time: number, call: Promise<T>): Promise<T | "waits"> {
    let end: T | "waits" = "waits";
    void call.then((value) => {
      end = value;
    });
    await settle();
    await vi.advanceTimersByTimeAsync(time);
    await settle();
    return end;
  }

  it.each([
    ["that never answers", false],
    ["whose body never comes", true],
  ])(
    "Given a refresh %s, when the limit is over, then the person stays signed in, the session is still saved, and a later refresh works",
    async (_name, noBody) => {
      const { client, held, people } = await hanging("token", { noBody });
      const before = await client.getSession();

      expect(await endAfter(LIMIT_MS, client.refreshSession())).toBeUndefined();

      expect(held.signals[0]?.aborted).toBe(true);
      expect(people).not.toContain(null);
      expect(await client.hasSavedSession()).toBe(true);
      expect(await client.getSession()).toEqual(before);
      held.isOn = false;
      await vi.advanceTimersByTimeAsync(2 * MINUTE);
      await client.refreshSession();
      expect((await client.getSession())?.accessToken).not.toBe(before?.accessToken);
    },
  );

  it("Given a saved session that has expired and a refresh that never answers, when the app opens, then it goes on after the limit and the session is still saved", async () => {
    const { held } = await hanging("token");
    closeApp();
    vi.setSystemTime(NOW.getTime() + 2 * HOUR);
    const opened = startNewClient(URL_HOSTED);

    expect(await endAfter(LIMIT_MS, opened.getSession())).toBeNull();

    expect(await opened.hasSavedSession()).toBe(true);
    held.isOn = false;
    await vi.advanceTimersByTimeAsync(3 * MINUTE);
    await settle();
    expect(await opened.getSession()).toMatchObject({ userId: DANI });
  });

  it.each([
    ["never answers", false],
    ["answers with no end to its body", true],
  ])(
    'Given a code check that %s, when the limit is over, then it says "try again", not that the code is wrong',
    async (_name, noBody) => {
      const { client } = await hanging("verify", { isNew: true, noBody });

      expect(await endAfter(LIMIT_MS, client.verifyCode(PHONE, CODE))).toEqual({
        ok: false,
        error: "verify_failed",
      });
    },
  );

  it("Given a code send that never answers, when the limit is over, then it fails", async () => {
    const { client } = await hanging("otp", { isNew: true });

    expect(await endAfter(LIMIT_MS, client.sendCode(PHONE))).toEqual({
      ok: false,
      error: "send_failed",
    });
  });

  it("Given a session from a log in that Supabase never confirms, when the limit is over, then it is not kept and no one is signed in later", async () => {
    const { client, people } = await hanging("user", { isNew: true });

    expect(await endAfter(LIMIT_MS, client.adoptSession(tokens("adopted")))).toBe(false);

    await vi.advanceTimersByTimeAsync(5 * MINUTE);
    await settle();
    expect(people.filter((person) => person !== null)).toEqual([]);
    expect(phone.keychain.size).toBe(0);
  });

  it("Given a slow answer inside the limit, then it is used", async () => {
    const { client } = await hanging("user", { isNew: true, waitMs: LIMIT_MS - 1000 });

    expect(await endAfter(LIMIT_MS, client.adoptSession(tokens("adopted")))).toBe(true);
  });

  it("Given a log out that Supabase never answers, when the limit is over, then it ends and the session is gone from the phone", async () => {
    const { client, people } = await hanging("logout");

    expect(await endAfter(LIMIT_MS, client.signOut())).toBeUndefined();

    expect(people.at(-1)).toBeNull();
    expect(phone.keychain.size).toBe(0);
  });
});

// Spec: agent-os/specs/2026-12-26-1515-lost-answer-sign-up (B732), "A caller's stop signal".
describe("A call its caller can stop (B732)", () => {
  it("Given a Supabase call with a caller's signal, when the caller stops it, then the request is stopped", async () => {
    fakeServer();
    startNewClient(URL_HOSTED);
    await settle();
    let sent: AbortSignal | null | undefined;
    vi.stubGlobal("fetch", (_input: string, init?: RequestInit) => {
      sent = init?.signal;
      return new Promise(() => undefined);
    });
    const caller = new AbortController();
    // auth-js passes no signal of a caller today, so its `fetch` is called as it would.
    const call = phone.authFetch?.(`${URL_HOSTED}/auth/v1/user`, { signal: caller.signal });
    call?.catch(() => undefined);
    await settle();
    const before = sent?.aborted;

    caller.abort();

    expect(before).toBe(false);
    expect(sent?.aborted).toBe(true);
  });
});
