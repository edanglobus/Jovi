// B118 acceptance: web "Stay logged in for 30 days". The feature door with config from a fake
// /config.json, the real supabase-js adapter and a stubbed fetch that answers like Supabase Auth,
// the Jovi API and its /auth/web-session routes on the web's own origin. No network.
// Spec: agent-os/specs/2026-12-15-0135-web-stay-logged-in
// B163 (429, network, 30 s backoff on open): agent-os/specs/2026-12-15-0555-web-session-hardening
import { getHealth, type PhoneE164, WEB_SESSION_HEADER } from "@jovi/shared";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import {
  API_URL,
  CODE,
  CONFIGURED,
  loadPage,
  OWNER,
  STAY_LOGGED_IN,
  shareSharedCode,
  stubBrowser,
  tokenWith,
  type WebSessionAnswers,
  webTokenWith,
} from "../../../test/auth.fake";

shareSharedCode();

const PHONE = "+15552140198" as PhoneE164;
const NOW = Date.parse("2026-12-15T15:00:00Z");
const HOUR = 3600 * 1000;
/** What the stub's start answers: the access token the API sends back after start. */
const STARTED = webTokenWith(OWNER, 100);
const FIRST_REFRESH = webTokenWith(OWNER, 201);

beforeEach(() => {
  vi.useFakeTimers({
    toFake: ["Date", "setTimeout", "clearTimeout", "setInterval", "clearInterval"],
  });
  vi.setSystemTime(NOW);
});

afterEach(() => {
  vi.useRealTimers();
  vi.unstubAllGlobals();
  vi.restoreAllMocks();
});

/** Fresh page with this config and these API answers; the session store started. */
async function open(
  values: Record<string, string>,
  options: { webSession?: WebSessionAnswers; apiStatusFor?: (token: string | null) => number } = {},
) {
  const browser = stubBrowser({
    businesses: OWNER,
    ...(options.webSession ? { webSession: options.webSession } : {}),
    ...(options.apiStatusFor ? { apiStatusFor: options.apiStatusFor } : {}),
  });
  const page = await loadPage(values);
  const { authClient, sessionStore } = page.auth.getWebAuth();
  await sessionStore.start();
  return { ...browser, ...page, authClient, sessionStore };
}

/**
 * Opens the page with the flag on (its one refresh on open answers 422: no cookie yet) and logs
 * in with the box ticked. `webCalls` lists only the web session calls from the log in on.
 */
async function rememberedLogIn(
  webSession: WebSessionAnswers = {},
  apiStatusFor?: (token: string | null) => number,
) {
  const refresh = [422, ...[webSession.refresh ?? 422].flat()];
  const opened = await open(STAY_LOGGED_IN, {
    webSession: { ...webSession, refresh },
    ...(apiStatusFor ? { apiStatusFor } : {}),
  });
  const baseline = opened.webSessionCalls().length;
  const result = await opened.authClient.verifyCode(PHONE, CODE, { remember: true });
  await vi.waitFor(() => expect(opened.auth.pageFor(opened.sessionStore.state())).toBe("owner"));
  const webCalls = () => opened.webSessionCalls().slice(baseline);
  return { ...opened, result, webCalls };
}

/** Every value kept in a Web Storage. */
const storedText = (storage: {
  length: number;
  key(i: number): string | null;
  getItem(k: string): string | null;
}) =>
  Array.from({ length: storage.length }, (_, i) => {
    const key = storage.key(i) ?? "";
    return `${key}=${storage.getItem(key) ?? ""}`;
  }).join("\n");

describe("log in page: flag off", () => {
  it("Given the flag is off or missing, when the log in page opens, then the web never calls refreshWebSession on open", async () => {
    const missing = await open(CONFIGURED);
    const missingCalls = missing.webSessionCalls();
    vi.unstubAllGlobals();
    const off = await open({ ...CONFIGURED, EXPO_PUBLIC_WEB_STAY_LOGGED_IN: "off" });

    expect(missingCalls).toEqual([]);
    expect(off.webSessionCalls()).toEqual([]);
    expect(off.auth.pageFor(off.sessionStore.state())).toBe("log_in");
  });
});

describe("box off: B97 tab-only, unchanged", () => {
  it("Given the box is off, when the code is accepted, then the session is written only to the tab's sessionStorage (B97), startWebSession is never called and nothing is written to localStorage", async () => {
    const { authClient, auth, sessionStore, tab, local, webSessionCalls } =
      await open(STAY_LOGGED_IN);

    const result = await authClient.verifyCode(PHONE, CODE, { remember: false });

    expect(result).toMatchObject({ ok: true });
    await vi.waitFor(() => expect(auth.pageFor(sessionStore.state())).toBe("owner"));
    expect(tab.length).toBeGreaterThan(0);
    expect(storedText(tab)).toContain("refresh-1");
    expect(local.setItem).not.toHaveBeenCalled();
    expect(local.length).toBe(0);
    expect(webSessionCalls().filter((call) => call.path === "/auth/web-session")).toEqual([]);
  });

  it("Given no remember option (as before B118), when the code is accepted, then startWebSession is never called", async () => {
    const { authClient, webSessionCalls, local } = await open(STAY_LOGGED_IN);

    await authClient.verifyCode(PHONE, CODE);

    expect(webSessionCalls().filter((call) => call.path === "/auth/web-session")).toEqual([]);
    expect(local.length).toBe(0);
  });
});

describe("box on: start", () => {
  it("Given the box is on, when the code is accepted, then startWebSession is called once with the new access token as Authorization: Bearer, the new refresh token in the body and the header x-jovi-web: 1, and afterwards no refresh token is in sessionStorage, localStorage or the supabase-js client", async () => {
    const { result, webCalls, tab, local, supabaseCalls, sessionStore } = await rememberedLogIn();

    const starts = webCalls().filter((call) => call.path === "/auth/web-session");
    // Two hours on: supabase-js must not refresh (it holds no refresh token) nor sign out.
    await vi.advanceTimersByTimeAsync(2 * HOUR);

    expect(result).toMatchObject({ ok: true });
    expect(starts).toHaveLength(1);
    expect(starts[0]?.method).toBe("POST");
    expect(starts[0]?.url.startsWith(API_URL)).toBe(false);
    expect(starts[0]?.headers.get("authorization")).toBe(`Bearer ${tokenWith(OWNER, 1)}`);
    expect(starts[0]?.headers.get(WEB_SESSION_HEADER)).toBe("1");
    expect(starts[0]?.body).toEqual({ refreshToken: "refresh-1" });
    expect(storedText(tab)).not.toContain("refresh-1");
    expect(tab.length).toBe(0);
    expect(local.length).toBe(0);
    expect(local.setItem).not.toHaveBeenCalled();
    expect(supabaseCalls("/auth/v1/token")).toEqual([]);
    expect(supabaseCalls("/auth/v1/logout")).toEqual([]);
    expect(await sessionStore.accessToken()).toBe(STARTED);
  });

  it("Given the box is on and startWebSession fails, when the code is accepted, then the person is still signed in, tab-only as with the box off", async () => {
    const { authClient, auth, sessionStore, tab, local, webSessionCalls } = await open(
      STAY_LOGGED_IN,
      {
        webSession: { start: 503 },
      },
    );

    const result = await authClient.verifyCode(PHONE, CODE, { remember: true });

    expect(result).toMatchObject({ ok: true });
    await vi.waitFor(() => expect(auth.pageFor(sessionStore.state())).toBe("owner"));
    expect(webSessionCalls().filter((call) => call.path === "/auth/web-session")).toHaveLength(1);
    expect(storedText(tab)).toContain("refresh-1");
    expect(local.length).toBe(0);
    expect(await sessionStore.accessToken()).toBe(tokenWith(OWNER, 1));
  });
});

describe("remembered session on the web", () => {
  it("Given a remembered session, when the web keeps it, then only the access token is in memory and it asks refreshWebSession 60 s before expiresAt", async () => {
    const { sessionStore, webCalls, tab, local } = await rememberedLogIn({ refresh: 200 });
    const refreshes = () => webCalls().filter((call) => call.path === "/auth/web-session/refresh");

    const atStart = await sessionStore.accessToken();
    await vi.advanceTimersByTimeAsync(HOUR - 61 * 1000);
    const before = refreshes().length;
    await vi.advanceTimersByTimeAsync(2 * 1000);

    expect(atStart).toBe(STARTED);
    expect(before).toBe(0);
    expect(refreshes()).toHaveLength(1);
    expect(refreshes()[0]?.headers.get(WEB_SESSION_HEADER)).toBe("1");
    expect(await sessionStore.accessToken()).toBe(FIRST_REFRESH);
    expect(tab.length).toBe(0);
    expect(local.length).toBe(0);
  });

  it("Given no tab session, when the web opens and refreshWebSession answers 200, then the person is signed in without the log in page", async () => {
    const { auth, sessionStore, webSessionCalls } = await open(STAY_LOGGED_IN, {
      webSession: { refresh: 200 },
    });
    const { gateFor } = await import("./auth-gate");

    const page = auth.pageFor(sessionStore.state());

    expect(page).toBe("owner");
    expect(gateFor(page, "/")).toBe("show");
    expect(webSessionCalls().map((call) => `${call.method} ${call.path}`)).toEqual([
      "POST /auth/web-session/refresh",
    ]);
    expect(await sessionStore.accessToken()).toBe(FIRST_REFRESH);
  });

  it("Given no tab session, when the web opens and refreshWebSession answers 422, then the log in page shows", async () => {
    const { auth, sessionStore, webSessionCalls } = await open(STAY_LOGGED_IN, {
      webSession: { refresh: 422 },
    });

    const page = auth.pageFor(sessionStore.state());

    expect(page).toBe("log_in");
    expect(webSessionCalls()).toHaveLength(1);
  });

  it("Given a remembered session, when a timed refresh fails (503 or network), then it is tried again in 30 s", async () => {
    const { sessionStore, webCalls, auth } = await rememberedLogIn({ refresh: [503, 200] });
    const refreshes = () => webCalls().filter((call) => call.path === "/auth/web-session/refresh");

    await vi.advanceTimersByTimeAsync(HOUR - 59 * 1000);
    const afterFirst = refreshes().length;
    await vi.advanceTimersByTimeAsync(28 * 1000);
    const before30s = refreshes().length;
    await vi.advanceTimersByTimeAsync(4 * 1000);

    expect(afterFirst).toBe(1);
    expect(before30s).toBe(1);
    expect(refreshes()).toHaveLength(2);
    expect(await sessionStore.accessToken()).toBe(FIRST_REFRESH);
    expect(auth.pageFor(sessionStore.state())).toBe("owner");
  });

  it("Given a remembered session, when a timed refresh answers 422, then the timer stops: no more timed refreshes", async () => {
    const { webCalls, auth, sessionStore } = await rememberedLogIn({ refresh: [422, 200] });
    const refreshes = () => webCalls().filter((call) => call.path === "/auth/web-session/refresh");

    await vi.advanceTimersByTimeAsync(HOUR);
    const afterFirst = refreshes().length;
    await vi.advanceTimersByTimeAsync(3 * HOUR);

    expect(afterFirst).toBe(1);
    expect(refreshes()).toHaveLength(1);
    // Still shown signed in: the next API 401 tries once more, then log in shows.
    expect(auth.pageFor(sessionStore.state())).toBe("owner");
  });

  it("Given no tab session, when the web opens and refreshWebSession answers 422, then a later session read does not ask again", async () => {
    const { sessionStore, webSessionCalls } = await open(STAY_LOGGED_IN, {
      webSession: { refresh: [422, 200] },
    });

    const later = await sessionStore.accessToken();

    expect(later).toBeNull();
    expect(webSessionCalls()).toHaveLength(1);
  });

  it("Given a remembered session, when the person taps Log out, then endWebSession is called, memory is cleared and the log in page shows", async () => {
    const { auth, sessionStore, webCalls } = await rememberedLogIn();

    await auth.logOut();

    const ends = webCalls().filter((call) => call.path === "/auth/web-session/log-out");
    expect(ends).toHaveLength(1);
    expect(ends[0]?.method).toBe("POST");
    expect(ends[0]?.headers.get(WEB_SESSION_HEADER)).toBe("1");
    expect(ends[0]?.body).toEqual({ userId: "user-1" });
    expect(auth.pageFor(sessionStore.state())).toBe("log_in");
    expect(await sessionStore.accessToken()).toBeNull();
  });

  it("Given a remembered session, when Log out answers 503, then the person stays signed in and the retry error shows", async () => {
    const { auth, sessionStore } = await rememberedLogIn({ logOut: 503 });

    const outcome = await auth.logOut().then(
      (value: unknown) => ({ value }),
      (error: unknown) => ({ error }),
    );

    // Either a failed result or a thrown error tells the page to show the retry message.
    expect(outcome).not.toEqual({ value: undefined });
    expect(auth.pageFor(sessionStore.state())).toBe("owner");
    expect(await sessionStore.accessToken()).toBe(STARTED);
  });

  it("Given a remembered session, when the API answers 401 for the current token, then refreshWebSession is tried once first; on 200 the call is retried with the new token and the person stays signed in", async () => {
    const { api, auth, sessionStore, webCalls, apiCalls } = await rememberedLogIn(
      { refresh: 200 },
      (token) => (token === STARTED ? 401 : 200),
    );

    const result = await api.getApi().call(getHealth, {});

    expect(result).toEqual({ ok: true, value: { status: "ok" } });
    expect(webCalls().filter((call) => call.path === "/auth/web-session/refresh")).toHaveLength(1);
    expect(apiCalls().map((headers) => headers.get("authorization"))).toEqual([
      `Bearer ${STARTED}`,
      `Bearer ${FIRST_REFRESH}`,
    ]);
    expect(auth.pageFor(sessionStore.state())).toBe("owner");
  });

  it("Given a remembered session, when the API answers 401 and that one refresh answers 422 (ended), then the log in page shows and endWebSession is not called (B394: it could end a newer log in of the same person); no second refresh is tried", async () => {
    const { api, auth, sessionStore, webCalls } = await rememberedLogIn(
      { refresh: [422, 200] },
      () => 401,
    );

    await api.getApi().call(getHealth, {});

    await vi.waitFor(() => expect(auth.pageFor(sessionStore.state())).toBe("log_in"));
    const paths = webCalls().map((call) => call.path);
    expect(paths.filter((path) => path === "/auth/web-session/refresh")).toHaveLength(1);
    expect(paths.filter((path) => path === "/auth/web-session/log-out")).toEqual([]);
  });

  it("Given a remembered session, when the API answers 401 and that one refresh fails (503 or network), then the original 401 is answered, the session is kept and endWebSession is not called", async () => {
    const { api, auth, sessionStore, webCalls } = await rememberedLogIn(
      { refresh: [503, 200] },
      () => 401,
    );

    const result = await api.getApi().call(getHealth, {});

    expect(result).toMatchObject({ ok: false, status: 401 });
    const paths = webCalls().map((call) => call.path);
    expect(paths.filter((path) => path === "/auth/web-session/refresh")).toHaveLength(1);
    expect(paths.filter((path) => path === "/auth/web-session/log-out")).toEqual([]);
    expect(auth.pageFor(sessionStore.state())).toBe("owner");
    expect(await sessionStore.accessToken()).toBe(STARTED);
  });
});

const SECOND = 1000;
/** The wait before refreshWebSession is asked again after a failure (B118 REFRESH_RETRY_MS). */
const RETRY_MS = 30 * SECOND;

/** Fresh page and store for each failure kind; the globals are reset between them. */
async function forEachFailure<T>(run: (failure: 429 | "network") => Promise<T>) {
  const outcomes: Record<string, T> = {};
  for (const failure of [429, "network"] as const) {
    vi.unstubAllGlobals();
    outcomes[String(failure)] = await run(failure);
  }
  return outcomes;
}

/** Collects unhandled rejections while it is on. */
function watchUnhandled() {
  const seen: unknown[] = [];
  const listener = (reason: unknown) => void seen.push(reason);
  process.on("unhandledRejection", listener);
  return { seen, stop: () => void process.off("unhandledRejection", listener) };
}

describe("B163: 429 and network on refresh (web)", () => {
  it("Given a remembered session, when a timed refresh answers 429 rate_limited, then it is tried again in 30 s and the person stays signed in", async () => {
    const { sessionStore, webCalls, auth } = await rememberedLogIn({ refresh: [429, 200] });
    const refreshes = () => webCalls().filter((call) => call.path === "/auth/web-session/refresh");

    await vi.advanceTimersByTimeAsync(HOUR - 59 * SECOND);
    const afterFirst = refreshes().length;
    const pageAfterFirst = auth.pageFor(sessionStore.state());
    await vi.advanceTimersByTimeAsync(RETRY_MS - 2 * SECOND);
    const before30s = refreshes().length;
    await vi.advanceTimersByTimeAsync(4 * SECOND);

    expect(afterFirst).toBe(1);
    expect(pageAfterFirst).toBe("owner");
    expect(before30s).toBe(1);
    expect(refreshes()).toHaveLength(2);
    expect(await sessionStore.accessToken()).toBe(FIRST_REFRESH);
    expect(auth.pageFor(sessionStore.state())).toBe("owner");
  });

  it("Given a remembered session, when a timed refresh fails on the network (fetch throws), then it is tried again in 30 s, the person stays signed in and no error escapes the timer", async () => {
    const unhandled = watchUnhandled();
    const { sessionStore, webCalls, auth } = await rememberedLogIn({
      refresh: ["network", 200],
    });
    const refreshes = () => webCalls().filter((call) => call.path === "/auth/web-session/refresh");

    await vi.advanceTimersByTimeAsync(HOUR - 59 * SECOND);
    const afterFirst = refreshes().length;
    const pageAfterFirst = auth.pageFor(sessionStore.state());
    await vi.advanceTimersByTimeAsync(RETRY_MS - 2 * SECOND);
    const before30s = refreshes().length;
    await vi.advanceTimersByTimeAsync(4 * SECOND);
    unhandled.stop();

    expect(afterFirst).toBe(1);
    expect(pageAfterFirst).toBe("owner");
    expect(before30s).toBe(1);
    expect(refreshes()).toHaveLength(2);
    expect(await sessionStore.accessToken()).toBe(FIRST_REFRESH);
    expect(auth.pageFor(sessionStore.state())).toBe("owner");
    expect(unhandled.seen).toEqual([]);
  });

  it("Given no tab session, when the web opens and refreshWebSession answers 429, then the log in page shows and the answer is not kept (a read after 30 s asks again)", async () => {
    const { auth, sessionStore, webSessionCalls } = await open(STAY_LOGGED_IN, {
      webSession: { refresh: [429, 200] },
    });
    const pageAtOpen = auth.pageFor(sessionStore.state());

    await vi.advanceTimersByTimeAsync(RETRY_MS);
    const later = await sessionStore.accessToken();

    expect(pageAtOpen).toBe("log_in");
    expect(webSessionCalls()).toHaveLength(2);
    expect(later).toBe(FIRST_REFRESH);
    await vi.waitFor(() => expect(auth.pageFor(sessionStore.state())).toBe("owner"));
  });

  it("Given no tab session, when the web opens and refreshWebSession fails on the network, then the log in page shows, sessionStore.start() does not throw and the answer is not kept (a read after 30 s asks again)", async () => {
    stubBrowser({ businesses: OWNER, webSession: { refresh: ["network", 200] } });
    const page = await loadPage(STAY_LOGGED_IN);
    const { sessionStore } = page.auth.getWebAuth();
    const webSessionCalls = () =>
      vi.mocked(fetch).mock.calls.filter(([input]) => String(input).includes("/auth/web-session"));

    const started = await sessionStore.start().then(
      () => "started",
      (error: unknown) => error,
    );
    const pageAtOpen = page.auth.pageFor(sessionStore.state());
    await vi.advanceTimersByTimeAsync(RETRY_MS);
    const later = await sessionStore.accessToken();

    expect(started).toBe("started");
    expect(pageAtOpen).toBe("log_in");
    expect(webSessionCalls()).toHaveLength(2);
    expect(later).toBe(FIRST_REFRESH);
  });

  it("Given a remembered session, when the API answers 401 and that one refresh answers 429, then the first 401 is answered, the session is kept and endWebSession is not called", async () => {
    const { api, auth, sessionStore, webCalls } = await rememberedLogIn(
      { refresh: [429, 200] },
      () => 401,
    );

    const result = await api.getApi().call(getHealth, {});

    expect(result).toMatchObject({ ok: false, status: 401 });
    const paths = webCalls().map((call) => call.path);
    expect(paths.filter((path) => path === "/auth/web-session/refresh")).toHaveLength(1);
    expect(paths.filter((path) => path === "/auth/web-session/log-out")).toEqual([]);
    expect(auth.pageFor(sessionStore.state())).toBe("owner");
    expect(await sessionStore.accessToken()).toBe(STARTED);
  });

  it("Given a remembered session, when the API answers 401 and that one refresh fails on the network, then the first 401 is answered, the session is kept and endWebSession is not called", async () => {
    const { api, auth, sessionStore, webCalls } = await rememberedLogIn(
      { refresh: ["network", 200] },
      () => 401,
    );

    const result = await api.getApi().call(getHealth, {});

    expect(result).toMatchObject({ ok: false, status: 401 });
    const paths = webCalls().map((call) => call.path);
    expect(paths.filter((path) => path === "/auth/web-session/refresh")).toHaveLength(1);
    expect(paths.filter((path) => path === "/auth/web-session/log-out")).toEqual([]);
    expect(auth.pageFor(sessionStore.state())).toBe("owner");
    expect(await sessionStore.accessToken()).toBe(STARTED);
  });

  it("Given a remembered session, when Log out answers 429 or fails on the network, then the person stays signed in and Log out rejects (the page shows the retry error, as for 503)", async () => {
    const outcomes = await forEachFailure(async (failure) => {
      const { auth, sessionStore } = await rememberedLogIn({ logOut: failure });
      const rejected = await auth.logOut().then(
        () => false,
        () => true,
      );
      return {
        rejected,
        page: auth.pageFor(sessionStore.state()),
        token: await sessionStore.accessToken(),
      };
    });

    const signedIn = { rejected: true, page: "owner", token: STARTED };
    expect(outcomes).toEqual({ "429": signedIn, network: signedIn });
  });

  it("Given the box is on, when startWebSession answers 429 or fails on the network, then the person is still signed in, tab-only as with the box off", async () => {
    const outcomes = await forEachFailure(async (failure) => {
      const { authClient, auth, sessionStore, tab, local, webSessionCalls } = await open(
        STAY_LOGGED_IN,
        { webSession: { start: failure } },
      );
      const result = await authClient.verifyCode(PHONE, CODE, { remember: true });
      await vi.waitFor(() => expect(auth.pageFor(sessionStore.state())).toBe("owner"));
      return {
        ok: result.ok,
        starts: webSessionCalls().filter((call) => call.path === "/auth/web-session").length,
        inTab: storedText(tab).includes("refresh-1"),
        localItems: local.length,
        token: await sessionStore.accessToken(),
      };
    });

    const tabOnly = { ok: true, starts: 1, inTab: true, localItems: 0, token: tokenWith(OWNER, 1) };
    expect(outcomes).toEqual({ "429": tabOnly, network: tabOnly });
  });
});

describe("B163: 30 s backoff on open (web)", () => {
  it("Given no tab session and the refresh on open failed (503), when the session is read again within 30 s, then refreshWebSession is not called and no one is signed in", async () => {
    const { auth, sessionStore, webSessionCalls } = await open(STAY_LOGGED_IN, {
      webSession: { refresh: [503, 200] },
    });

    await vi.advanceTimersByTimeAsync(RETRY_MS - SECOND);
    const later = await sessionStore.accessToken();

    expect(later).toBeNull();
    expect(webSessionCalls()).toHaveLength(1);
    expect(auth.pageFor(sessionStore.state())).toBe("log_in");
  });

  it("Given no tab session and the refresh on open failed (503), when the session is read again 30 s after the failure, then refreshWebSession is called once more and a 200 signs the person in", async () => {
    const { auth, sessionStore, webSessionCalls } = await open(STAY_LOGGED_IN, {
      webSession: { refresh: [503, 200] },
    });
    const pageAtOpen = auth.pageFor(sessionStore.state());

    await vi.advanceTimersByTimeAsync(RETRY_MS);
    const later = await sessionStore.accessToken();

    expect(pageAtOpen).toBe("log_in");
    expect(webSessionCalls()).toHaveLength(2);
    expect(later).toBe(FIRST_REFRESH);
    await vi.waitFor(() => expect(auth.pageFor(sessionStore.state())).toBe("owner"));
  });

  it("Given the refresh on open failed and 30 s passed, when several session reads come at once, then refreshWebSession is called once", async () => {
    const { sessionStore, webSessionCalls } = await open(STAY_LOGGED_IN, {
      webSession: { refresh: [503, 200] },
    });
    await vi.advanceTimersByTimeAsync(RETRY_MS - SECOND);
    await sessionStore.accessToken();
    const callsInWait = webSessionCalls().length;
    await vi.advanceTimersByTimeAsync(SECOND);

    const reads = await Promise.all([
      sessionStore.accessToken(),
      sessionStore.accessToken(),
      sessionStore.accessToken(),
    ]);

    expect(callsInWait).toBe(1);
    expect(webSessionCalls()).toHaveLength(2);
    expect(reads).toEqual([FIRST_REFRESH, FIRST_REFRESH, FIRST_REFRESH]);
  });

  it("Given no tab session, when the refresh on open answers 422, then later reads never ask again, also after 30 s", async () => {
    const { sessionStore, webSessionCalls } = await open(STAY_LOGGED_IN, {
      webSession: { refresh: [422, 200] },
    });

    const soon = await sessionStore.accessToken();
    await vi.advanceTimersByTimeAsync(RETRY_MS + SECOND);
    const later = await sessionStore.accessToken();
    await vi.advanceTimersByTimeAsync(HOUR);
    const muchLater = await sessionStore.accessToken();

    expect([soon, later, muchLater]).toEqual([null, null, null]);
    expect(webSessionCalls()).toHaveLength(1);
  });
});
