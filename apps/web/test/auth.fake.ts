// Test helpers for web log in. Never shipped: only test files import this, and it lives outside
// src/ because it uses vitest (a dev dependency; boundaries rule no-dev-deps-in-prod-code).
// - createFakeAuthClient: the AuthClient port in memory (same as the shared one)
// - stubBrowser: the tab's sessionStorage and localStorage in memory, and a fetch that answers
//   like Supabase Auth (phone OTP) and the Jovi API, so the real adapter runs with no network
// - the API's password log in and reset routes (B134): `authAnswers`, `passwordCalls`
// - sign up and business setup (B275): `auth.signUpCode`, `auth.signUp`, `setup`; a business
//   made by POST /v1/businesses is in every token handed out after it, as the real API does
// - `servers` (B394, B396): a cookie jar, sessions that die and answers that can be held, in place
//   of the listed answers. `session-servers.fake.ts`; more than one tab: `tabs.fake.ts`
import * as shared from "@jovi/shared";
import {
  type AuthClient,
  type AuthSession,
  type BusinessActions,
  err,
  ok,
  type PhoneE164,
} from "@jovi/shared";
import { vi } from "vitest";
import type { SessionServers } from "./session-servers.fake";

export const SUPABASE_URL = "https://abcdefgh.supabase.co";
export const PUBLISHABLE_KEY = "sb_publishable_test";
export const API_URL = "https://api.example.com";
export const CODE = "482917";
/** The web's own origin: /auth/web-session is called there, never on the API url (B118). */
export const WEB_ORIGIN = "https://owner.example.com";
export const WEB_SESSION_PATH = "/auth/web-session";
export const A = "0193b6a0-7c00-7000-8000-00000000000a";
export const OWNER = { [A]: ["job.create", "job.view_all"] } as const satisfies BusinessActions;
export const TECH = { [A]: ["job.create"] } as const satisfies BusinessActions;

const base64Url = (value: unknown) =>
  btoa(JSON.stringify(value)).replace(/\+/g, "-").replace(/\//g, "_").replace(/=+$/, "");

/** A JWT shaped token (jti n is the nth code accepted in a stubBrowser) with a businesses claim (ADR 0010). Not signed: the web never checks it. */
export const tokenWith = (businesses: BusinessActions, jti = 0, userId = "user-1") =>
  `${base64Url({ alg: "ES256", typ: "JWT" })}.${base64Url({
    sub: userId,
    jti,
    businesses,
  })}.sig`;

/** The password the stub's `POST /auth/password-logins` takes (B134). */
export const PASSWORD = "right-password-1";

/**
 * A token the API's password routes answer (B134), with an `exp` far ahead, so supabase-js
 * `setSession` keeps it instead of refreshing. n is the nth session those routes handed out.
 */
export const sessionTokenWith = (businesses: BusinessActions, n: number) =>
  `${base64Url({ alg: "ES256", typ: "JWT" })}.${base64Url({
    sub: "user-1",
    jti: `pw-${n}`,
    exp: 4102444800,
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

/** An HTTP status, or "network": fetch throws, as in a browser that is offline (B163). */
export type WebSessionAnswer = number | "network";

/** Answers of the API's /auth/web-session routes (B118), by HTTP status. */
export interface WebSessionAnswers {
  /** POST /auth/web-session. Default 200. */
  start?: WebSessionAnswer;
  /** POST /auth/web-session/refresh, one answer per call (the last repeats). Default 422 (no cookie). */
  refresh?: WebSessionAnswer | WebSessionAnswer[];
  /** POST /auth/web-session/log-out. Default 204. */
  logOut?: WebSessionAnswer;
}

/** Throws like fetch does when the network is down. */
const networkDown = (): never => {
  throw new TypeError("fetch failed");
};

/** The access token the stub's web session routes hand out: start is 100, the nth refresh that answers 200 is 200 + n. */
export const webTokenWith = (businesses: BusinessActions, n: number, userId?: string) =>
  tokenWith(businesses, n, userId);

/** Who a session is handed out to (B390: two owners on one tab). */
export interface Person {
  userId: string;
  businesses: BusinessActions;
}

/** One API answer: an HTTP status with its error code, or "network" (fetch throws). */
export type ApiAnswer =
  | "network"
  | { status: number; code?: string; details?: { path: string; message: string }[] };

/** The actions the creator of a business holds (owner). */
export const OWNER_ACTIONS: BusinessActions[string] = [
  "business.manage",
  "job.create",
  "job.view_all",
  "team.manage",
];

/** Answers of the public password routes (B134). Defaults act like the real API. */
export interface AuthAnswers {
  /** POST /auth/password-logins. Default: 200 with a session for PASSWORD, else 422 login_failed. */
  logIn?: ApiAnswer;
  /** POST /auth/password-resets. Default 202, for a known and an unknown name alike. */
  reset?: ApiAnswer;
  /** POST /auth/password-resets/confirm. Default: 200 with a session for CODE, else 422 code_invalid. */
  confirm?: ApiAnswer;
  /** POST /auth/sign-up/codes (B275). Default 202, for a new and a known address alike. */
  signUpCode?: ApiAnswer;
  /** POST /auth/sign-up (B275). Default: 201 with a session for CODE, else 422 code_invalid. */
  signUp?: ApiAnswer;
}

/** Answers of the business setup routes (B275). Defaults act like the real API. */
export interface SetupAnswers {
  /** POST /v1/businesses, one answer per call (the last repeats). Default 201 with the business. */
  create?: ApiAnswer | ApiAnswer[];
  /** PATCH /v1/businesses/{id}, one answer per call (the last repeats). Default 200. */
  update?: ApiAnswer | ApiAnswer[];
}

interface BrowserOptions {
  /** Answers Supabase Auth and the /auth/web-session routes itself; wins over the answers below. */
  servers?: SessionServers;
  /** The password log in and reset routes (B134). */
  auth?: AuthAnswers;
  businesses?: BusinessActions;
  /** Who the next session is for, read each time (B390); wins over `businesses`. */
  person?: () => Person;
  tab?: ReturnType<typeof memoryStorage>;
  /** The browser's localStorage, passed again to act as the same browser (B672). Default: empty. */
  local?: ReturnType<typeof memoryStorage>;
  apiStatus?: number;
  /** The API status for a call made with this bearer token (wins over apiStatus). */
  apiStatusFor?: (token: string | null) => number;
  webSession?: WebSessionAnswers;
  /** Runs while the API call is in flight, before it answers. */
  duringApiCall?: () => Promise<void>;
  /** The business setup routes (B275). */
  setup?: SetupAnswers;
  /** Supabase's refresh token route, one answer per call (the last repeats). Default 200. */
  supabaseRefresh?: WebSessionAnswer | WebSessionAnswer[];
}

const SUPABASE_USER = {
  id: "user-1",
  aud: "authenticated",
  role: "authenticated",
  phone: "15552140198",
  app_metadata: {},
  user_metadata: {},
  created_at: "2026-12-14T10:00:00Z",
};

/** Supabase Auth's answer to a code: a session for the right code, 403 for a wrong one. */
function verifyAnswer(init: RequestInit | undefined, person: Person, issued: number) {
  const body = JSON.parse(String(init?.body ?? "{}")) as { token?: string };
  if (body.token !== CODE) {
    return json(403, {
      code: 403,
      error_code: "otp_expired",
      msg: "Token has expired or is invalid",
    });
  }
  return sessionAnswer(person, issued);
}

/** A Supabase Auth session for the nth token handed out (a code or a refresh). */
function sessionAnswer({ userId, businesses }: Person, issued: number) {
  return json(200, {
    access_token: tokenWith(businesses, issued, userId),
    token_type: "bearer",
    expires_in: 3600,
    expires_at: Math.floor(Date.now() / 1000) + 3600,
    refresh_token: `refresh-${issued}`,
    user: { ...SUPABASE_USER, id: userId },
  });
}

const PASSWORD_PATHS = [
  "/auth/password-logins",
  "/auth/password-resets",
  "/auth/password-resets/confirm",
  "/auth/sign-up/codes",
  "/auth/sign-up",
];

const answerFor = (path: string, answers: AuthAnswers): ApiAnswer | undefined =>
  ({
    "/auth/password-logins": answers.logIn,
    "/auth/password-resets": answers.reset,
    "/auth/password-resets/confirm": answers.confirm,
    "/auth/sign-up/codes": answers.signUpCode,
    "/auth/sign-up": answers.signUp,
  })[path];

const SENT = { resendAfterSeconds: 30, expiresInSeconds: 600 };

/** The API's password routes (B134): a session, or the contract's error codes. */
function passwordAnswer(
  path: string,
  init: RequestInit | undefined,
  answers: AuthAnswers,
  session: () => Response,
) {
  const body = JSON.parse(String(init?.body ?? "{}")) as { password?: string; code?: string };
  const given = answerFor(path, answers);
  if (given === "network") return networkDown();
  if (given && given.status >= 300) return failedAnswer(given);
  if (path === "/auth/password-resets" || path === "/auth/sign-up/codes") return json(202, SENT);
  if (!given && path === "/auth/sign-up" && body.code !== CODE) {
    return json(422, { error: { code: "code_invalid", message: "No" } });
  }
  if (!given && path === "/auth/password-logins" && body.password !== PASSWORD) {
    return json(422, { error: { code: "login_failed", message: "No" } });
  }
  if (!given && path === "/auth/password-resets/confirm" && body.code !== CODE) {
    return json(422, { error: { code: "code_invalid", message: "No" } });
  }
  return session();
}

/** An answer with the contract's error shape. */
function failedAnswer(given: { status: number; code?: string; details?: unknown }) {
  return json(given.status, {
    error: {
      code: given.code ?? "failed",
      message: "No",
      ...(given.details ? { details: given.details } : {}),
    },
  });
}

/** One answer per call from a list (the last repeats). */
function nth<T>(list: T | T[] | undefined, index: number): T | undefined {
  if (list === undefined) return undefined;
  const all = [list].flat() as T[];
  return all[Math.min(index, all.length - 1)];
}

/** A listed answer as a Response, or null for the route's own good answer. */
function givenAnswer(given: ApiAnswer | undefined): Response | null {
  if (given === "network") return networkDown();
  if (given && given.status >= 300) return failedAnswer(given);
  return null;
}

/** POST /v1/businesses (B275): the business, or a listed failure. */
function createdAnswer(given: ApiAnswer | undefined, body: Record<string, unknown>) {
  return (
    givenAnswer(given) ??
    json(201, {
      business: {
        id: body.id,
        name: body.name,
        timeZone: body.timeZone,
        defaultTechPercent: body.defaultTechPercent ?? 35,
      },
      jobTypes: [],
    })
  );
}

/** PATCH /v1/businesses/{id} (B275): the whole business, or a listed failure. */
function updatedAnswer(given: ApiAnswer | undefined, id: string, body: Record<string, unknown>) {
  return (
    givenAnswer(given) ??
    json(200, {
      business: {
        id,
        name: "Business",
        phone: body.phone ?? null,
        address: null,
        timeZone: "America/Chicago",
        googlePlace: null,
        settleUp: { weekday: 5, nextOn: "2026-12-25" },
      },
    })
  );
}

/** POST /v1/businesses and PATCH /v1/businesses/{id} (B275). */
function setupRoutes(answers: SetupAnswers, onCreated: (id: string) => void) {
  let creates = 0;
  let updates = 0;
  return (path: string, init: RequestInit | undefined): Response | null => {
    const method = (init?.method ?? "GET").toUpperCase();
    const body = JSON.parse(String(init?.body ?? "{}")) as Record<string, unknown>;
    if (method === "POST" && path === "/v1/businesses") {
      const given = nth(answers.create, creates);
      creates += 1;
      const answer = createdAnswer(given, body);
      if (answer.status === 201) onCreated(String(body.id));
      return answer;
    }
    const match = /^\/v1\/businesses\/([^/]+)$/.exec(path);
    if (method === "PATCH" && match) {
      const given = nth(answers.update, updates);
      updates += 1;
      return updatedAnswer(given, match[1] ?? "", body);
    }
    return null;
  };
}

async function apiAnswer(
  options: BrowserOptions,
  url: string,
  init: RequestInit | undefined,
  session: () => Response,
  setup: ReturnType<typeof setupRoutes>,
) {
  await options.duringApiCall?.();
  const path = new URL(url).pathname;
  if (PASSWORD_PATHS.includes(path)) return passwordAnswer(path, init, options.auth ?? {}, session);
  const setupAnswer = setup(path, init);
  if (setupAnswer) return setupAnswer;
  const bearer = new Headers(init?.headers).get("authorization");
  const token = bearer?.startsWith("Bearer ") ? bearer.slice(7) : null;
  const status = options.apiStatusFor?.(token) ?? options.apiStatus ?? 200;
  return status === 200
    ? json(200, { status: "ok" })
    : json(status, { error: { code: "unauthorized", message: "Sign in" } });
}

const failedWith = (status: number) =>
  json(status, {
    error: {
      code:
        status === 422
          ? "session_invalid"
          : status === 503
            ? "auth_unavailable"
            : status === 429
              ? "rate_limited"
              : "failed",
      message: "Try again",
    },
  });

/**
 * The API's /auth/web-session routes on the web's own origin (B118). The cookie is HttpOnly: the
 * page never sees it, so the stub keeps no token the page could read.
 */
function webSessionRoutes(answers: WebSessionAnswers, person: () => Person) {
  let refreshes = 0;
  let refreshed = 0;
  const access = (n: number) => {
    const { businesses, userId } = person();
    return json(200, {
      accessToken: webTokenWith(businesses, n, userId),
      expiresAt: new Date(Date.now() + 3600 * 1000).toISOString(),
    });
  };
  const refresh = () => {
    const list = [answers.refresh ?? 422].flat();
    const status = list[Math.min(refreshes, list.length - 1)] ?? 422;
    refreshes += 1;
    if (status === "network") return networkDown();
    if (status !== 200) return failedWith(status);
    refreshed += 1;
    return access(200 + refreshed);
  };
  const logOut = () => {
    const status = answers.logOut ?? 204;
    if (status === "network") return networkDown();
    return status === 204 ? new Response(null, { status }) : failedWith(status);
  };
  const start = () => {
    const status = answers.start ?? 200;
    if (status === "network") return networkDown();
    return status === 200 ? access(100) : failedWith(status);
  };
  return (path: string) => {
    if (path === `${WEB_SESSION_PATH}/refresh`) return refresh();
    if (path === `${WEB_SESSION_PATH}/log-out`) return logOut();
    return start();
  };
}

const RealChannel = globalThis.BroadcastChannel;
const openChannels: BroadcastChannel[] = [];
class KeptChannel extends RealChannel {
  constructor(name: string) {
    super(name);
    openChannels.push(this);
  }
}

/**
 * Stubs the browser globals. The same tab storage can be passed again to act as a reload. Each
 * call is a new page: the last one is closed, so it hears no message and sends none (B394).
 */
export function stubBrowser(options: BrowserOptions = {}) {
  for (const channel of openChannels.splice(0)) channel.close();
  vi.stubGlobal("BroadcastChannel", KeptChannel);
  const tab = options.tab ?? memoryStorage();
  const local = options.local ?? memoryStorage();
  let issued = 0;
  let sessions = 0;
  let refreshes = 0;
  // A business made by POST /v1/businesses is in every token handed out after it (B275).
  let created: BusinessActions = {};
  const current = (): BusinessActions => ({
    ...(options.person?.().businesses ?? options.businesses ?? OWNER),
    ...created,
  });
  const person = (): Person => ({
    userId: options.person?.().userId ?? SUPABASE_USER.id,
    businesses: current(),
  });
  const webSession = webSessionRoutes(options.webSession ?? {}, person);
  const setup = setupRoutes(options.setup ?? {}, (id) => {
    created = { ...created, [id]: OWNER_ACTIONS };
  });
  /** A session from the API's password routes (B134), as the contract shapes it. */
  const passwordSession = () => {
    sessions += 1;
    return json(200, {
      session: {
        accessToken: sessionTokenWith(current(), sessions),
        refreshToken: `refresh-pw-${sessions}`,
        expiresAt: "2100-01-01T00:00:00.000Z",
      },
    });
  };
  /** Supabase refresh, the Jovi API, or its /auth/web-session routes on the web's own origin. */
  const otherAnswer = (url: string, init: RequestInit | undefined) => {
    // supabase-js auto refresh (B97 tab session; never with "Stay logged in", B277).
    if (url.startsWith(`${SUPABASE_URL}/auth/v1/token?grant_type=refresh_token`)) {
      const status = nth(options.supabaseRefresh, refreshes) ?? 200;
      refreshes += 1;
      if (status === "network") return networkDown();
      if (status !== 200) return json(status, { code: status, msg: "Try again" });
      issued += 1;
      return sessionAnswer(person(), issued);
    }
    if (url.startsWith(API_URL)) return apiAnswer(options, url, init, passwordSession, setup);
    const path = new URL(url, WEB_ORIGIN).pathname;
    if (path.startsWith(WEB_SESSION_PATH)) return webSession(path);
    throw new Error(`No network in tests: ${url}`);
  };
  const answerListed = async (url: string, init: RequestInit | undefined) => {
    if (url.startsWith(`${SUPABASE_URL}/auth/v1/otp`)) return json(200, {});
    if (url.startsWith(`${SUPABASE_URL}/auth/v1/logout`))
      return new Response(null, { status: 204 });
    // supabase-js setSession reads the user of a token it is handed (B134 adoptSession).
    if (url.startsWith(`${SUPABASE_URL}/auth/v1/user`)) return json(200, SUPABASE_USER);
    if (url.startsWith(`${SUPABASE_URL}/auth/v1/verify`)) {
      const answer = verifyAnswer(init, person(), issued + 1);
      if (answer.ok) issued += 1;
      return answer;
    }
    return otherAnswer(url, init);
  };
  const fetch = vi.fn(async (input: string | URL | Request, init?: RequestInit) => {
    const url = String(input instanceof Request ? input.url : input);
    const served = url.startsWith(API_URL) ? undefined : options.servers?.answer(url, init);
    return served ?? answerListed(url, init);
  });
  vi.stubGlobal("sessionStorage", tab);
  vi.stubGlobal("localStorage", local);
  vi.stubGlobal("fetch", fetch);
  const apiCalls = () =>
    fetch.mock.calls
      .filter(([input]) => String(input).startsWith(API_URL))
      .map(([, init]) => new Headers(init?.headers));
  /** Calls to /auth/web-session/* with path, method, headers and parsed body. */
  const webSessionCalls = () =>
    fetch.mock.calls
      .map(([input, init]) => ({
        url: String(input instanceof Request ? input.url : input),
        init,
      }))
      .filter(({ url }) => new URL(url, WEB_ORIGIN).pathname.startsWith(WEB_SESSION_PATH))
      .map(({ url, init }) => ({
        url,
        path: new URL(url, WEB_ORIGIN).pathname,
        method: (init?.method ?? "GET").toUpperCase(),
        headers: new Headers(init?.headers),
        body: typeof init?.body === "string" ? (JSON.parse(init.body) as unknown) : undefined,
        credentials: init?.credentials,
      }));
  /** Calls to Supabase Auth with this path start, such as "/auth/v1/token". */
  const supabaseCalls = (path: string) =>
    fetch.mock.calls.filter(([input]) =>
      String(input instanceof Request ? input.url : input).startsWith(`${SUPABASE_URL}${path}`),
    );
  /** Bodies sent to one of the API's password routes (B134), such as "/auth/password-logins". */
  const passwordCalls = (path: string) =>
    fetch.mock.calls
      .filter(([input]) => {
        const url = String(input instanceof Request ? input.url : input);
        return url.startsWith(API_URL) && new URL(url).pathname === path;
      })
      .map(([, init]) => JSON.parse(String(init?.body ?? "{}")) as Record<string, unknown>);
  /** Every call in order as "METHOD path" (API and Supabase), to check what came first (B275). */
  const callOrder = () =>
    fetch.mock.calls.map(([input, init]) => {
      const url = new URL(String(input instanceof Request ? input.url : input), WEB_ORIGIN);
      const method = (init?.method ?? "GET").toUpperCase();
      return `${method} ${url.pathname}${url.search}`;
    });
  /** Calls to one API path with method, bearer token and parsed body (B275). */
  const apiCallsTo = (method: string, path: RegExp | string) =>
    fetch.mock.calls
      .filter(([input, init]) => {
        const url = String(input instanceof Request ? input.url : input);
        if (!url.startsWith(API_URL)) return false;
        const pathname = new URL(url).pathname;
        const samePath = typeof path === "string" ? pathname === path : path.test(pathname);
        return samePath && (init?.method ?? "GET").toUpperCase() === method;
      })
      .map(([input, init]) => ({
        path: new URL(String(input instanceof Request ? input.url : input)).pathname,
        token: new Headers(init?.headers).get("authorization")?.slice(7) ?? null,
        body: JSON.parse(String(init?.body ?? "{}")) as Record<string, unknown>,
      }));
  return {
    tab,
    local,
    fetch,
    apiCalls,
    webSessionCalls,
    supabaseCalls,
    passwordCalls,
    callOrder,
    apiCallsTo,
  };
}

/**
 * For a test file that loads many pages: they share one `@jovi/shared`. It keeps nothing of a page,
 * and loading its schemas again was most of the time of each `loadPage`.
 * If shared code ever keeps something between calls, load it fresh again.
 */
export function shareSharedCode() {
  vi.doMock("@jovi/shared", () => ({ ...shared }));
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

/** CONFIGURED with the "Stay logged in for 30 days" flag on (B118). */
export const STAY_LOGGED_IN = { ...CONFIGURED, EXPO_PUBLIC_WEB_STAY_LOGGED_IN: "on" };
