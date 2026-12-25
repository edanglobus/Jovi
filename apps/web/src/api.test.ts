/// <reference types="node" />
// The web API client. Web reads api failures from @jovi/shared only; the web copy is gone (B279).
import { existsSync, readdirSync, readFileSync } from "node:fs";
import { closeSettlement, getHealth, type PhoneE164 } from "@jovi/shared";
import { afterEach, describe, expect, it, vi } from "vitest";
import {
  CODE,
  CONFIGURED,
  loadPage,
  OWNER,
  STAY_LOGGED_IN,
  stubBrowser,
  tokenWith,
  WEB_SESSION_PATH,
} from "../test/auth.fake";

const API_URL = "https://api.example.com";
const UUID = "0193b0a0-0000-7000-8000-0000000000c3";
const BUSINESS_ID = "0193b0a0-0000-7000-8000-0000000000a1";
const TECH_ID = "0193b0a0-0000-7000-8000-0000000000a2";

const json = (status: number, body: unknown) =>
  new Response(JSON.stringify(body), { status, headers: { "content-type": "application/json" } });

/** Stubs the browser fetch; returns the calls it got. */
function stubFetch(answer: Response = json(200, { status: "ok" })) {
  const fetch = vi.fn(async (_url: string, _init?: RequestInit) => answer.clone());
  vi.stubGlobal("fetch", fetch);
  const sent = () => {
    const [url, init] = fetch.mock.calls[0] ?? [];
    return { url, headers: new Headers(init?.headers) };
  };
  return { fetch, sent };
}

/** Fresh modules, config loaded from a fake /config.json with these values. */
async function loadWith(values: Record<string, string>) {
  vi.resetModules();
  const config = await import("./config");
  await config.loadConfig(async () => new Response(JSON.stringify(values)));
  return import("./api");
}

afterEach(() => {
  vi.unstubAllGlobals();
  vi.restoreAllMocks();
});

describe("web API client", () => {
  it("Given config with an API url, when the web client calls a route, then the browser fetch gets that url plus the route path, with accept: application/json", async () => {
    const { getApi } = await loadWith({ EXPO_PUBLIC_API_URL: API_URL });
    const { fetch, sent } = stubFetch();

    const result = await getApi().call(getHealth, {});

    expect(result).toEqual({ ok: true, value: { status: "ok" } });
    expect(fetch).toHaveBeenCalledTimes(1);
    expect(sent().url).toBe(`${API_URL}/health`);
    expect(sent().headers.get("accept")).toBe("application/json");
  });

  it("Given config with no API url, when the web client calls a route, then it answers service_unavailable and nothing is fetched", async () => {
    const { getApi } = await loadWith({});
    const { fetch } = stubFetch();

    const result = await getApi().call(getHealth, {});

    expect(result).toMatchObject({ ok: false, error: { code: "service_unavailable" } });
    expect(fetch).not.toHaveBeenCalled();
  });

  it("Given an idempotent route and no key, when the web client calls it, then idempotency-key is a new crypto.randomUUID()", async () => {
    const { getApi } = await loadWith({ EXPO_PUBLIC_API_URL: API_URL });
    const { sent } = stubFetch(json(500, { error: { code: "internal_error", message: "x" } }));
    const randomUUID = vi.spyOn(crypto, "randomUUID").mockReturnValue(UUID);

    await getApi().call(closeSettlement, { body: { businessId: BUSINESS_ID, techId: TECH_ID } });

    expect(randomUUID).toHaveBeenCalledTimes(1);
    expect(sent().headers.get("idempotency-key")).toBe(UUID);
  });

  it("Given no one signed in, when the web client calls a route, then no authorization header is sent", async () => {
    const { getApi } = await loadWith({ EXPO_PUBLIC_API_URL: API_URL });
    const { sent } = stubFetch();

    await getApi().call(getHealth, {});

    expect(sent().headers.has("authorization")).toBe(false);
  });

  it("Given getAccessToken and onUnauthorized, when the API answers 401, then onUnauthorized gets the token that was sent", async () => {
    const { createWebApi } = await loadWith({ EXPO_PUBLIC_API_URL: API_URL });
    const { sent } = stubFetch(json(401, { error: { code: "unauthorized", message: "No" } }));
    const onUnauthorized = vi.fn();
    const api = createWebApi({
      baseUrl: API_URL,
      getAccessToken: async () => "token-1",
      onUnauthorized,
    });

    const result = await api.call(getHealth, {});

    expect(result).toMatchObject({ ok: false, status: 401 });
    expect(sent().headers.get("authorization")).toBe("Bearer token-1");
    expect(onUnauthorized).toHaveBeenCalledWith("token-1");
  });

  it("Given config loaded, when getApi() is read twice, then it is the same client; before config loaded, it throws", async () => {
    vi.resetModules();
    const before = await import("./api");

    const readEarly = () => before.getApi();

    expect(readEarly).toThrow();
    const { getApi } = await loadWith({ EXPO_PUBLIC_API_URL: API_URL });
    expect(getApi()).toBe(getApi());
  });
});

// Spec: agent-os/specs/2026-12-14-2205-web-login (Session). getApi() carries the tab's session.
describe("web API client with a session", () => {
  const PHONE = "+15552140198" as PhoneE164;

  /** A page load with Supabase in config, the session store started, signed in with a code. */
  async function signedIn(options: Parameters<typeof stubBrowser>[0] = {}) {
    const browser = stubBrowser({ businesses: OWNER, ...options });
    const page = await loadPage(CONFIGURED);
    const { authClient, sessionStore } = page.auth.getWebAuth();
    await sessionStore.start();
    await authClient.verifyCode(PHONE, CODE);
    await vi.waitFor(() => expect(sessionStore.state().status).toBe("signed_in"));
    return { ...browser, ...page, authClient, sessionStore };
  }

  it("Given a signed-in owner, when getApi() calls a route, then it sends authorization: Bearer <access token>", async () => {
    const { api, apiCalls } = await signedIn();

    await api.getApi().call(getHealth, {});

    expect(apiCalls()[0]?.get("authorization")).toBe(`Bearer ${tokenWith(OWNER, 1)}`);
  });

  it("Given the API answers 401 for the current token, when onUnauthorized runs, then the session is cleared and the log in page shows", async () => {
    const { api, auth, sessionStore, tab } = await signedIn({ apiStatus: 401 });

    const result = await api.getApi().call(getHealth, {});

    expect(result).toMatchObject({ ok: false, status: 401 });
    await vi.waitFor(() => expect(auth.pageFor(sessionStore.state())).toBe("log_in"));
    expect(tab.length).toBe(0);
  });

  it("Given the API answers 401 for an older token, when onUnauthorized runs, then the person stays signed in", async () => {
    let signInAgain: () => Promise<void> = async () => undefined;
    const { api, auth, authClient, sessionStore } = await signedIn({
      apiStatus: 401,
      duringApiCall: () => signInAgain(),
    });
    signInAgain = async () => {
      signInAgain = async () => undefined;
      await authClient.verifyCode(PHONE, CODE);
      await vi.waitFor(() =>
        expect(sessionStore.state()).toMatchObject({
          session: { accessToken: tokenWith(OWNER, 2) },
        }),
      );
    };

    await api.getApi().call(getHealth, {});
    await new Promise((resolve) => setTimeout(resolve, 0));

    expect(auth.pageFor(sessionStore.state())).toBe("owner");
    expect(await sessionStore.accessToken()).toBe(tokenWith(OWNER, 2));
  });
});

// Spec: agent-os/specs/2026-12-22-1100-clear-reads-on-sign-out (Answers still on their way)
describe("web API client when the session ends (B390)", () => {
  const PHONE = "+15552140198" as PhoneE164;

  /** Signed in with a code; `during` runs once while the first API call is on its way. */
  async function signedIn(during: () => Promise<void> = async () => undefined) {
    let first = true;
    const browser = stubBrowser({
      duringApiCall: async () => {
        if (!first) return;
        first = false;
        await during();
      },
    });
    const page = await loadPage(CONFIGURED);
    const { authClient, sessionStore } = page.auth.getWebAuth();
    await sessionStore.start();
    const logIn = async () => {
      await authClient.verifyCode(PHONE, CODE);
      await vi.waitFor(() => expect(sessionStore.state().status).toBe("signed_in"));
    };
    await logIn();
    return { ...browser, ...page, sessionStore, logIn };
  }

  it("Given an API call on its way, when the session ends before an OK answer, then the call answers a `session_ended` failure", async () => {
    let end: () => Promise<void> = async () => undefined;
    const { api, auth, sessionStore } = await signedIn(() => end());
    end = () => auth.logOut();

    const result = await api.getApi().call(getHealth, {});

    expect(sessionStore.state().status).toBe("signed_out");
    expect(result).toMatchObject({ ok: false, error: { code: "session_ended" } });
  });

  it("Given an API call on its way, when the session ends before an OK answer, then the call answers a `session_ended` failure, also when the same person logged in again", async () => {
    let end: () => Promise<void> = async () => undefined;
    const { api, auth, sessionStore, logIn } = await signedIn(() => end());
    end = async () => {
      await auth.logOut();
      await logIn();
    };

    const result = await api.getApi().call(getHealth, {});

    expect(sessionStore.state().status).toBe("signed_in");
    expect(result).toMatchObject({ ok: false, error: { code: "session_ended" } });
  });

  it("Given a call that waits for its token, when the session becomes owner B's first, then nothing is sent in B's name and the call answers a `session_ended` failure", async () => {
    let person = { userId: "user-a", businesses: OWNER };
    const { apiCalls } = stubBrowser({ person: () => person });
    const { api, auth } = await loadPage(CONFIGURED);
    const { authClient, sessionStore } = auth.getWebAuth();
    await sessionStore.start();
    await authClient.verifyCode(PHONE, CODE);
    await vi.waitFor(() => expect(sessionStore.state().status).toBe("signed_in"));
    const readSession = authClient.getSession.bind(authClient);
    vi.spyOn(authClient, "getSession").mockImplementationOnce(async () => {
      person = { userId: "user-b", businesses: OWNER };
      await authClient.verifyCode(PHONE, CODE);
      await vi.waitFor(() =>
        expect(sessionStore.state()).toMatchObject({ session: { userId: "user-b" } }),
      );
      return readSession();
    });

    const result = await api.getApi().call(getHealth, {});

    expect(result).toMatchObject({ ok: false, error: { code: "session_ended" } });
    expect(apiCalls().filter((headers) => headers.has("authorization"))).toEqual([]);
  });

  it("Given an API call on its way, when the session ends before a refusal, then the call answers a `session_ended` failure, so no next step is sent on that refusal", async () => {
    let end: () => Promise<void> = async () => undefined;
    const browser = stubBrowser({ apiStatus: 422, duringApiCall: () => end() });
    const { api, auth } = await loadPage(CONFIGURED);
    const { authClient, sessionStore } = auth.getWebAuth();
    await sessionStore.start();
    await authClient.verifyCode(PHONE, CODE);
    await vi.waitFor(() => expect(sessionStore.state().status).toBe("signed_in"));
    end = () => auth.logOut();

    const result = await api.getApi().call(getHealth, {});

    expect(browser.apiCalls()).toHaveLength(1);
    expect(result).toMatchObject({ ok: false, error: { code: "session_ended" } });
  });

  it("Given a token refresh between two steps of a write (business setup), when the session becomes someone else's first, then the refresh answers false, so the next step is not sent", async () => {
    let person = { userId: "user-a", businesses: OWNER };
    stubBrowser({ person: () => person, webSession: { start: 200, refresh: 200 } });
    const { auth } = await loadPage(STAY_LOGGED_IN);
    const { authClient, refresher, sessionStore } = auth.getWebAuth();
    await authClient.verifyCode(PHONE, CODE, { remember: true });
    await sessionStore.start();
    person = { userId: "user-b", businesses: OWNER };

    const refreshed = await refresher.refreshSession();

    expect(sessionStore.state()).toMatchObject({ session: { userId: "user-b" } });
    expect(refreshed).toBe(false);
  });

  // Spec: agent-os/specs/2026-12-25-1831-time-limit-and-offline (B604)
  it("Given a 401 whose body never comes, when a session of this tab made the call, then the session ends at once, and the call still answers its 401 when the body does", async () => {
    const { api, fetch, sessionStore } = await signedIn();
    let sendBody: (body: unknown) => void = () => undefined;
    const body = new Promise((resolve) => {
      sendBody = resolve;
    });
    fetch.mockResolvedValueOnce({ ok: false, status: 401, json: () => body } as Response);

    const call = api.getApi().call(getHealth, {});
    await vi.waitFor(() => expect(sessionStore.state().status).toBe("signed_out"));
    sendBody({ error: { code: "unauthorized", message: "No" } });

    expect(await call).toMatchObject({ ok: false, status: 401, error: { code: "unauthorized" } });
  });

  it("Given an API call on its way, when only the token of the same person is refreshed, then the call answers as it came", async () => {
    let refresh: () => Promise<void> = async () => undefined;
    const { api, auth, sessionStore } = await signedIn(() => refresh());
    refresh = async () => {
      expect(await auth.getWebAuth().refresher.refreshSession()).toBe(true);
    };

    const result = await api.getApi().call(getHealth, {});

    expect(sessionStore.state()).toMatchObject({ session: { accessToken: tokenWith(OWNER, 2) } });
    expect(result).toEqual({ ok: true, value: { status: "ok" } });
  });

  it("Given a remembered session and a 401 whose refresh is on its way, when the session ends first, then the call is not sent again and the person is not signed back in", async () => {
    const { fetch, apiCalls } = stubBrowser({
      apiStatus: 401,
      webSession: { start: 200, refresh: 200 },
    });
    const answer = fetch.getMockImplementation();
    let release: () => void = () => undefined;
    const held = new Promise<void>((resolve) => {
      release = resolve;
    });
    let refreshes = 0;
    fetch.mockImplementation(async (input, init) => {
      if (String(input).endsWith(`${WEB_SESSION_PATH}/refresh`)) {
        refreshes += 1;
        await held;
      }
      if (!answer) throw new Error("No fetch to fall back to");
      return answer(input, init);
    });
    const { api, auth } = await loadPage(STAY_LOGGED_IN);
    const { authClient, remembered, sessionStore } = auth.getWebAuth();
    await authClient.verifyCode(PHONE, CODE, { remember: true });
    await sessionStore.start();
    expect(sessionStore.state().status).toBe("signed_in");

    const call = api.getApi().call(getHealth, {});
    await vi.waitFor(() => expect(refreshes).toBe(1));
    await auth.logOut();
    release();
    const result = await call;

    expect(result).toMatchObject({ ok: false, error: { code: "session_ended" } });
    expect(apiCalls()).toHaveLength(1);
    expect(remembered.isOn()).toBe(false);
    expect(sessionStore.state().status).toBe("signed_out");
  });
});

const srcRoot = new URL("./", import.meta.url);

/** Every .ts/.tsx file under dir, with its path relative to src. */
const files = (dir: URL, prefix = ""): { path: string; code: string }[] =>
  readdirSync(dir, { withFileTypes: true }).flatMap((entry) =>
    entry.isDirectory()
      ? files(new URL(`${entry.name}/`, dir), `${prefix}${entry.name}/`)
      : /\.tsx?$/.test(entry.name) && entry.name !== "api.test.ts"
        ? [{ path: `${prefix}${entry.name}`, code: readFileSync(new URL(entry.name, dir), "utf8") }]
        : [],
  );

describe("web uses the shared api failure", () => {
  it("Given the web source, when it is searched, then ApiFailure, valueOrThrow and codeOf come only from @jovi/shared and apps/web/src/api-failure.ts is gone", () => {
    const sources = files(srcRoot);

    const localImports = sources
      .filter(({ code }) => /from\s+["'](?:\.{1,2}\/)+(?:[\w-]+\/)*api-failure["']/.test(code))
      .map(({ path }) => path);
    const copyExists = existsSync(new URL("api-failure.ts", srcRoot));

    expect(sources.length).toBeGreaterThan(3);
    expect(localImports).toEqual([]);
    expect(copyExists).toBe(false);
  });
});
