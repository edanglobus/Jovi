// Test helpers for web log in. Never shipped: only test files import this, and it lives outside
// src/ because it uses vitest (a dev dependency; boundaries rule no-dev-deps-in-prod-code).
// - createFakeAuthClient: the AuthClient port in memory (same as the shared one)
// - stubBrowser: the tab's sessionStorage and localStorage in memory, and a fetch that answers
//   like Supabase Auth (phone OTP) and the Jovi API, so the real adapter runs with no network
import {
  type AuthClient,
  type AuthSession,
  type BusinessActions,
  err,
  ok,
  type PhoneE164,
} from "@jovi/shared";
import { vi } from "vitest";

export const SUPABASE_URL = "https://abcdefgh.supabase.co";
export const PUBLISHABLE_KEY = "sb_publishable_test";
export const API_URL = "https://api.example.com";
export const CODE = "482917";
export const A = "0193b6a0-7c00-7000-8000-00000000000a";
export const OWNER = { [A]: ["job.create", "job.view_all"] } as const satisfies BusinessActions;
export const TECH = { [A]: ["job.create"] } as const satisfies BusinessActions;

const base64Url = (value: unknown) =>
  btoa(JSON.stringify(value)).replace(/\+/g, "-").replace(/\//g, "_").replace(/=+$/, "");

/** A JWT shaped token (jti n is the nth code accepted in a stubBrowser) with a businesses claim (ADR 0010). Not signed: the web never checks it. */
export const tokenWith = (businesses: BusinessActions, jti = 0) =>
  `${base64Url({ alg: "ES256", typ: "JWT" })}.${base64Url({
    sub: "user-1",
    jti,
    businesses,
  })}.sig`;

export function createFakeAuthClient(options: { code?: string; sendFails?: boolean } = {}) {
  let session: AuthSession | null = null;
  const listeners = new Set<(session: AuthSession | null) => void>();
  const sentTo: PhoneE164[] = [];
  const set = (next: AuthSession | null) => {
    session = next;
    for (const listener of listeners) listener(next);
  };
  const client: AuthClient & { sentTo: PhoneE164[] } = {
    sentTo,
    async sendCode(phone) {
      if (options.sendFails) return err("send_failed");
      sentTo.push(phone);
      return ok(null);
    },
    async verifyCode(_phone, code) {
      if (code !== (options.code ?? CODE)) return err("wrong_code");
      const next = { accessToken: tokenWith(OWNER), userId: "user-1" };
      set(next);
      return ok(next);
    },
    async getSession() {
      return session;
    },
    onSessionChange(listener) {
      listeners.add(listener);
      return () => listeners.delete(listener);
    },
    async signOut() {
      set(null);
    },
  };
  return client;
}

/** A Web Storage in memory, with a spy on writes. */
export function memoryStorage() {
  const items = new Map<string, string>();
  const storage = {
    get length() {
      return items.size;
    },
    key: (index: number) => [...items.keys()][index] ?? null,
    getItem: (key: string) => items.get(key) ?? null,
    setItem: vi.fn((key: string, value: string) => void items.set(key, String(value))),
    removeItem: (key: string) => void items.delete(key),
    clear: () => items.clear(),
  };
  return storage;
}

const json = (status: number, body: unknown) =>
  new Response(JSON.stringify(body), { status, headers: { "content-type": "application/json" } });

interface BrowserOptions {
  businesses?: BusinessActions;
  tab?: ReturnType<typeof memoryStorage>;
  apiStatus?: number;
  /** Runs while the API call is in flight, before it answers. */
  duringApiCall?: () => Promise<void>;
}

/** Supabase Auth's answer to a code: a session for the right code, 403 for a wrong one. */
function verifyAnswer(init: RequestInit | undefined, businesses: BusinessActions, issued: number) {
  const body = JSON.parse(String(init?.body ?? "{}")) as { token?: string };
  if (body.token !== CODE) {
    return json(403, {
      code: 403,
      error_code: "otp_expired",
      msg: "Token has expired or is invalid",
    });
  }
  return json(200, {
    access_token: tokenWith(businesses, issued),
    token_type: "bearer",
    expires_in: 3600,
    expires_at: Math.floor(Date.now() / 1000) + 3600,
    refresh_token: `refresh-${issued}`,
    user: {
      id: "user-1",
      aud: "authenticated",
      role: "authenticated",
      phone: "15552140198",
      app_metadata: {},
      user_metadata: {},
      created_at: "2026-12-14T10:00:00Z",
    },
  });
}

async function apiAnswer(options: BrowserOptions) {
  await options.duringApiCall?.();
  const status = options.apiStatus ?? 200;
  return status === 200
    ? json(200, { status: "ok" })
    : json(status, { error: { code: "unauthorized", message: "Sign in" } });
}

/** Stubs the browser globals. The same tab storage can be passed again to act as a reload. */
export function stubBrowser(options: BrowserOptions = {}) {
  const tab = options.tab ?? memoryStorage();
  const local = memoryStorage();
  let issued = 0;
  const fetch = vi.fn(async (input: string | URL | Request, init?: RequestInit) => {
    const url = String(input instanceof Request ? input.url : input);
    if (url.startsWith(`${SUPABASE_URL}/auth/v1/otp`)) return json(200, {});
    if (url.startsWith(`${SUPABASE_URL}/auth/v1/logout`))
      return new Response(null, { status: 204 });
    if (url.startsWith(`${SUPABASE_URL}/auth/v1/verify`)) {
      const answer = verifyAnswer(init, options.businesses ?? OWNER, issued + 1);
      if (answer.ok) issued += 1;
      return answer;
    }
    if (url.startsWith(API_URL)) return apiAnswer(options);
    throw new Error(`No network in tests: ${url}`);
  });
  vi.stubGlobal("sessionStorage", tab);
  vi.stubGlobal("localStorage", local);
  vi.stubGlobal("fetch", fetch);
  const apiCalls = () =>
    fetch.mock.calls
      .filter(([input]) => String(input).startsWith(API_URL))
      .map(([, init]) => new Headers(init?.headers));
  return { tab, local, fetch, apiCalls };
}

/** Fresh modules with config from a fake /config.json, like a page (re)load. */
export async function loadPage(values: Record<string, string>) {
  vi.resetModules();
  const config = await import("../src/config");
  await config.loadConfig(async () => new Response(JSON.stringify(values)));
  const auth = await import("../src/features/auth");
  const api = await import("../src/api");
  return { auth, api, config };
}

export const CONFIGURED = {
  EXPO_PUBLIC_API_URL: API_URL,
  EXPO_PUBLIC_SUPABASE_URL: SUPABASE_URL,
  EXPO_PUBLIC_SUPABASE_PUBLISHABLE_KEY: PUBLISHABLE_KEY,
};
