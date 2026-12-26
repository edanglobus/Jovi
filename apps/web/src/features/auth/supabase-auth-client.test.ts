// Spec: agent-os/specs/2026-12-14-2205-web-login (Session). The real supabase-js adapter runs
// against a fetch that answers like Supabase Auth; no network.
import { createSessionStore, type PhoneE164 } from "@jovi/shared";
import type { SupabaseClient } from "@supabase/supabase-js";
import { afterEach, describe, expect, it, vi } from "vitest";
import {
  CODE,
  memoryStorage,
  OWNER,
  PUBLISHABLE_KEY,
  SUPABASE_URL,
  sessionTokenWith,
  stubBrowser,
  tokenWith,
  WEB_SESSION_PATH,
  webTokenWith,
} from "../../../test/auth.fake";
import { createSupabaseWeb, noSessionRefresher } from "./supabase-auth-client";

// The real supabase-js client, kept so a test can watch what Realtime is told (B118).
const clients = vi.hoisted(() => [] as unknown[]);
vi.mock("@supabase/supabase-js", async (importOriginal) => {
  const real = await importOriginal<typeof import("@supabase/supabase-js")>();
  return {
    ...real,
    createClient: (...args: Parameters<typeof real.createClient>) => {
      const client = real.createClient(...args);
      clients.push(client);
      return client;
    },
  };
});

const PHONE = "+15552140198" as PhoneE164;

afterEach(() => {
  vi.useRealTimers();
  vi.unstubAllGlobals();
  vi.restoreAllMocks();
});

describe("web Supabase auth client", () => {
  it("Given a signed-in owner, when the session is saved, then it is written only to the tab's sessionStorage, never to localStorage", async () => {
    const { tab, local } = stubBrowser();
    const auth = createSupabaseWeb(SUPABASE_URL, PUBLISHABLE_KEY).authClient;

    const result = await auth.verifyCode(PHONE, CODE);

    expect(result).toMatchObject({ ok: true, value: { accessToken: tokenWith(OWNER, 1) } });
    expect(tab.setItem).toHaveBeenCalled();
    expect(tab.length).toBeGreaterThan(0);
    expect(local.setItem).not.toHaveBeenCalled();
    expect(local.length).toBe(0);
  });

  it("Given a signed-in owner, when the page reloads in the same tab, then they are still signed in", async () => {
    const tab = memoryStorage();
    stubBrowser({ tab });
    await createSupabaseWeb(SUPABASE_URL, PUBLISHABLE_KEY).authClient.verifyCode(PHONE, CODE);
    vi.unstubAllGlobals();
    stubBrowser({ tab });

    const afterReload = await createSupabaseWeb(
      SUPABASE_URL,
      PUBLISHABLE_KEY,
    ).authClient.getSession();

    expect(afterReload).toEqual({ accessToken: tokenWith(OWNER, 1), userId: "user-1" });
  });

  it("Given a signed-in owner, when a new tab opens (empty sessionStorage), then no one is signed in", async () => {
    stubBrowser();
    await createSupabaseWeb(SUPABASE_URL, PUBLISHABLE_KEY).authClient.verifyCode(PHONE, CODE);
    vi.unstubAllGlobals();
    stubBrowser();

    const inNewTab = await createSupabaseWeb(SUPABASE_URL, PUBLISHABLE_KEY).authClient.getSession();

    expect(inNewTab).toBeNull();
  });

  it("Given a wrong code, when it is sent, then the adapter answers wrong_code and nothing is saved", async () => {
    const { tab } = stubBrowser();
    const auth = createSupabaseWeb(SUPABASE_URL, PUBLISHABLE_KEY).authClient;

    const result = await auth.verifyCode(PHONE, "000000");

    expect(result).toEqual({ ok: false, error: "wrong_code" });
    expect(tab.length).toBe(0);
  });

  it("Given a signed-in owner, when they sign out, then the tab's session is removed", async () => {
    const { tab } = stubBrowser();
    const auth = createSupabaseWeb(SUPABASE_URL, PUBLISHABLE_KEY).authClient;
    await auth.verifyCode(PHONE, CODE);

    await auth.signOut();

    expect(await auth.getSession()).toBeNull();
    expect(tab.length).toBe(0);
  });
});

// B118: spec agent-os/specs/2026-12-15-0135-web-stay-logged-in
describe("web Supabase auth client: remembered session (B118)", () => {
  it("Given a remembered session, when the access token changes, then Realtime gets the new token", async () => {
    vi.useFakeTimers({
      toFake: ["Date", "setTimeout", "clearTimeout", "setInterval", "clearInterval"],
    });
    try {
      vi.setSystemTime(Date.parse("2026-12-15T15:00:00Z"));
      stubBrowser({ webSession: { refresh: 200 } });
      clients.length = 0;
      const auth = createSupabaseWeb(SUPABASE_URL, PUBLISHABLE_KEY).authClient;
      const client = clients.at(-1) as SupabaseClient;
      const setAuth = vi.spyOn(client.realtime, "setAuth");
      await auth.verifyCode(PHONE, CODE, { remember: true });

      await vi.advanceTimersByTimeAsync(60 * 60 * 1000);

      const tokens = setAuth.mock.calls.map(([token]) => token);
      expect(tokens).toContain(webTokenWith(OWNER, 100));
      expect(tokens.at(-1)).toBe(webTokenWith(OWNER, 201));
    } finally {
      vi.useRealTimers();
    }
  });
});

// B277: spec agent-os/specs/2026-12-19-0820-web-stay-logged-in-refresh. One owner of the refresh
// token: with the box ticked supabase-js never refreshes, only the API's cookie does.
const SUPABASE_REFRESH = "/auth/v1/token?grant_type=refresh_token";
const HOUR = 60 * 60 * 1000;

function fakeClock() {
  vi.useFakeTimers({
    toFake: ["Date", "setTimeout", "clearTimeout", "setInterval", "clearInterval"],
  });
  vi.setSystemTime(Date.parse("2026-12-19T09:00:00Z"));
}

/** A browser tab supabase-js can watch: it refreshes on "visibilitychange" to visible. */
function visibleTab() {
  const events = new EventTarget();
  const page = { visibilityState: "visible" };
  vi.stubGlobal("window", events);
  vi.stubGlobal("document", page);
  return {
    async becomeVisible() {
      page.visibilityState = "hidden";
      events.dispatchEvent(new Event("visibilitychange"));
      page.visibilityState = "visible";
      events.dispatchEvent(new Event("visibilitychange"));
      await vi.advanceTimersByTimeAsync(0);
    },
  };
}

/** The web adapter with spies on its real supabase-js client. */
function webWithSpies(options: { stayLoggedIn?: boolean } = { stayLoggedIn: true }) {
  clients.length = 0;
  const web = createSupabaseWeb(SUPABASE_URL, PUBLISHABLE_KEY, options);
  const client = clients.at(-1) as SupabaseClient;
  return {
    ...web,
    stopAutoRefresh: vi.spyOn(client.auth, "stopAutoRefresh"),
    startAutoRefresh: vi.spyOn(client.auth, "startAutoRefresh"),
    supabaseSignOut: vi.spyOn(client.auth, "signOut"),
  };
}

/** When `POST /auth/web-session` (startWebSession) was called, in vitest's call order. */
function startWebSessionOrder(fetch: ReturnType<typeof stubBrowser>["fetch"]) {
  const index = fetch.mock.calls.findIndex(([input]) =>
    String(input instanceof Request ? input.url : input).endsWith(WEB_SESSION_PATH),
  );
  return fetch.mock.invocationCallOrder[index] ?? Number.NaN;
}

/** True when the last start of auto refresh came after its last stop. */
function runsAgain(spies: ReturnType<typeof webWithSpies>) {
  const lastStop = spies.stopAutoRefresh.mock.invocationCallOrder.at(-1);
  const lastStart = spies.startAutoRefresh.mock.invocationCallOrder.at(-1);
  return lastStop !== undefined && lastStart !== undefined && lastStart > lastStop;
}

describe("web Supabase auth client: one owner of the refresh token (B277)", () => {
  it("Given the box is ticked, when the code is accepted and startWebSession answers 200, then supabase-js auto refresh was stopped before startWebSession was called", async () => {
    const { fetch } = stubBrowser({ webSession: { start: 200 } });
    const web = webWithSpies();

    await web.authClient.verifyCode(PHONE, CODE, { remember: true });

    expect(web.stopAutoRefresh).toHaveBeenCalled();
    expect(web.stopAutoRefresh.mock.invocationCallOrder[0]).toBeLessThan(
      startWebSessionOrder(fetch),
    );
  });

  it("Given a remembered session started with the box ticked, when time passes the old access token's expiry and the tab becomes visible again, then supabase-js never calls /auth/v1/token?grant_type=refresh_token (only refreshWebSession refreshes)", async () => {
    fakeClock();
    const tab = visibleTab();
    const { fetch, supabaseCalls, webSessionCalls } = stubBrowser({ webSession: { refresh: 200 } });
    const answer = fetch.getMockImplementation();
    // The tab comes back past the token's expiry while startWebSession is still in flight.
    fetch.mockImplementation(async (input, init) => {
      if (String(input instanceof Request ? input.url : input).endsWith(WEB_SESSION_PATH)) {
        vi.setSystemTime(Date.now() + HOUR + 60 * 1000);
        await tab.becomeVisible();
      }
      return answer ? answer(input, init) : new Response(null, { status: 500 });
    });
    const web = webWithSpies();
    await web.authClient.verifyCode(PHONE, CODE, { remember: true });

    await vi.advanceTimersByTimeAsync(2 * HOUR);
    await tab.becomeVisible();

    expect(supabaseCalls(SUPABASE_REFRESH)).toHaveLength(0);
    expect(webSessionCalls().some(({ path }) => path === `${WEB_SESSION_PATH}/refresh`)).toBe(true);
  });

  it("Given the box is ticked on the password log in (adoptSession, B134), when startWebSession answers 200, then supabase-js auto refresh is stopped and never refreshes, as for the code log in", async () => {
    fakeClock();
    const tab = visibleTab();
    const { fetch, supabaseCalls } = stubBrowser({ webSession: { start: 200, refresh: 200 } });
    const web = webWithSpies();

    const kept = await web.adopter.adoptSession(
      { accessToken: sessionTokenWith(OWNER, 1), refreshToken: "refresh-pw-1" },
      { remember: true },
    );
    await vi.advanceTimersByTimeAsync(2 * HOUR);
    await tab.becomeVisible();

    expect(kept).toBe(true);
    expect(web.stopAutoRefresh).toHaveBeenCalled();
    expect(web.stopAutoRefresh.mock.invocationCallOrder[0]).toBeLessThan(
      startWebSessionOrder(fetch),
    );
    expect(supabaseCalls(SUPABASE_REFRESH)).toHaveLength(0);
  });

  it("Given the box is ticked, when the cookie takes the session, then supabase-js signOut is never called (no /auth/v1/logout call)", async () => {
    fakeClock();
    const { supabaseCalls, webSessionCalls } = stubBrowser({ webSession: { start: 200 } });
    const web = webWithSpies();

    await web.authClient.verifyCode(PHONE, CODE, { remember: true });
    await vi.advanceTimersByTimeAsync(HOUR);

    expect(webSessionCalls().map(({ path }) => path)).toContain(WEB_SESSION_PATH);
    expect(web.supabaseSignOut).not.toHaveBeenCalled();
    expect(supabaseCalls("/auth/v1/logout")).toHaveLength(0);
  });

  it("Given the box is ticked and startWebSession fails, when the log in finishes tab-only, then supabase-js auto refresh runs again and refreshes the tab session before it expires", async () => {
    fakeClock();
    const { supabaseCalls } = stubBrowser({ webSession: { start: 503 } });
    const web = webWithSpies();
    await web.authClient.verifyCode(PHONE, CODE, { remember: true });

    await vi.advanceTimersByTimeAsync(HOUR - 30 * 1000);

    expect(runsAgain(web)).toBe(true);
    expect(supabaseCalls(SUPABASE_REFRESH).length).toBeGreaterThan(0);
    expect(await web.authClient.getSession()).toEqual({
      accessToken: tokenWith(OWNER, 2),
      userId: "user-1",
    });
  });

  it("Given the box is ticked and supabase-js refuses the session (verifyOtp or setSession error), when the log in fails, then supabase-js auto refresh runs again", async () => {
    stubBrowser();
    const byCode = webWithSpies();
    const codeResult = await byCode.authClient.verifyCode(PHONE, "000000", { remember: true });
    const byPassword = webWithSpies();

    const kept = await byPassword.adopter.adoptSession(
      { accessToken: "not-a-jwt", refreshToken: "refresh-pw-1" },
      { remember: true },
    );

    expect(codeResult).toEqual({ ok: false, error: "wrong_code" });
    expect(kept).toBe(false);
    expect(runsAgain(byCode)).toBe(true);
    expect(runsAgain(byPassword)).toBe(true);
  });

  it("Given a remembered log in (box ticked), when the person logs out and logs in again with the box off on the same tab, then supabase-js auto refresh runs again and refreshes the tab session", async () => {
    fakeClock();
    const { supabaseCalls } = stubBrowser({ webSession: { start: 200 } });
    const web = webWithSpies();
    await web.authClient.verifyCode(PHONE, CODE, { remember: true });
    await web.authClient.signOut();

    await web.authClient.verifyCode(PHONE, CODE);
    await vi.advanceTimersByTimeAsync(HOUR - 30 * 1000);

    expect(runsAgain(web)).toBe(true);
    expect(supabaseCalls(SUPABASE_REFRESH).length).toBeGreaterThan(0);
  });

  it("Given the box is ticked and stopping auto refresh throws, when the person then logs in with the box off, then the session is saved in the tab (no session left held in memory)", async () => {
    const { tab } = stubBrowser({ webSession: { start: 200 } });
    const web = webWithSpies();
    web.stopAutoRefresh.mockRejectedValueOnce(new Error("stop failed"));
    await expect(web.authClient.verifyCode(PHONE, CODE, { remember: true })).rejects.toThrow();

    await web.authClient.verifyCode(PHONE, CODE);

    expect(tab.length).toBeGreaterThan(0);
  });

  it("Given the box is off, when the code is accepted, then supabase-js auto refresh runs and refreshes the tab session (B97 unchanged)", async () => {
    fakeClock();
    const { supabaseCalls } = stubBrowser();
    const web = webWithSpies();
    await web.authClient.verifyCode(PHONE, CODE);

    await vi.advanceTimersByTimeAsync(HOUR - 30 * 1000);

    expect(web.stopAutoRefresh).not.toHaveBeenCalled();
    expect(supabaseCalls(SUPABASE_REFRESH).length).toBeGreaterThan(0);
    expect(await web.authClient.getSession()).toEqual({
      accessToken: tokenWith(OWNER, 2),
      userId: "user-1",
    });
  });
});

// B275: spec agent-os/specs/2026-12-19-0905-web-create-account (Setup page). After the business
// setup the web asks for a new token now, through whoever owns the refresh token.
describe("web Supabase auth client: refreshSession (B275)", () => {
  it("Given a tab session, when refreshSession runs, then supabase-js refreshes and the new token is the session", async () => {
    const { supabaseCalls } = stubBrowser();
    const web = createSupabaseWeb(SUPABASE_URL, PUBLISHABLE_KEY);
    await web.authClient.verifyCode(PHONE, CODE);

    const refreshed = await web.refresher.refreshSession();

    expect(refreshed).toBe(true);
    expect(supabaseCalls("/auth/v1/token?grant_type=refresh_token")).toHaveLength(1);
    expect(await web.authClient.getSession()).toMatchObject({ accessToken: tokenWith(OWNER, 2) });
  });

  it("Given a remembered session, when refreshSession runs, then the API's cookie refreshes and supabase-js does not", async () => {
    const { supabaseCalls, webSessionCalls } = stubBrowser({
      webSession: { start: 200, refresh: 200 },
    });
    const web = createSupabaseWeb(SUPABASE_URL, PUBLISHABLE_KEY, { stayLoggedIn: true });
    await web.authClient.verifyCode(PHONE, CODE, { remember: true });
    const before = await web.authClient.getSession();

    const refreshed = await web.refresher.refreshSession();

    expect(refreshed).toBe(true);
    expect(webSessionCalls().filter((call) => call.path.endsWith("/refresh"))).toHaveLength(1);
    expect(supabaseCalls("/auth/v1/token?grant_type=refresh_token")).toHaveLength(0);
    expect((await web.authClient.getSession())?.accessToken).not.toBe(before?.accessToken);
  });

  // B390: agent-os/specs/2026-12-22-1100-clear-reads-on-sign-out (Answers still on their way)
  it("Given a remembered session whose refresh is on its way, when the session ends first, then the person is not signed back in", async () => {
    const { fetch } = stubBrowser({ webSession: { start: 200, refresh: 200 } });
    const answer = fetch.getMockImplementation();
    let release: () => void = () => undefined;
    const held = new Promise<void>((resolve) => {
      release = resolve;
    });
    fetch.mockImplementation(async (input, init) => {
      if (String(input).endsWith(`${WEB_SESSION_PATH}/refresh`)) await held;
      if (!answer) throw new Error("No fetch to fall back to");
      return answer(input, init);
    });
    const web = createSupabaseWeb(SUPABASE_URL, PUBLISHABLE_KEY, { stayLoggedIn: true });
    await web.authClient.verifyCode(PHONE, CODE, { remember: true });
    const told: unknown[] = [];
    web.authClient.onSessionChange((session) => told.push(session));

    const refreshing = web.refresher.refreshSession();
    await web.authClient.signOut();
    release();
    const refreshed = await refreshing;

    expect(refreshed).toBe(false);
    expect(web.remembered.isOn()).toBe(false);
    expect(told.at(-1)).toBeNull();
  });

  it("Given owner A's refresh is on its way, when A logs out and B logs in remembered before it answers, then B stays signed in", async () => {
    let person = { userId: "user-a", businesses: OWNER };
    const { fetch } = stubBrowser({
      person: () => person,
      webSession: { start: 200, refresh: 200 },
    });
    const answer = fetch.getMockImplementation();
    let release: () => void = () => undefined;
    const held = new Promise<void>((resolve) => {
      release = resolve;
    });
    fetch.mockImplementation(async (input, init) => {
      if (!answer) throw new Error("No fetch to fall back to");
      // Answered as it is when asked: the held answer is A's.
      const now = await answer(input, init);
      if (String(input).endsWith(`${WEB_SESSION_PATH}/refresh`)) await held;
      return now;
    });
    const web = createSupabaseWeb(SUPABASE_URL, PUBLISHABLE_KEY, { stayLoggedIn: true });
    await web.authClient.verifyCode(PHONE, CODE, { remember: true });
    const refreshing = web.refresher.refreshSession();
    await web.authClient.signOut();
    person = { userId: "user-b", businesses: OWNER };
    await web.authClient.verifyCode(PHONE, CODE, { remember: true });

    release();
    const refreshed = await refreshing;

    expect(refreshed).toBe(false);
    expect((await web.authClient.getSession())?.userId).toBe("user-b");
  });

  /** Owner A remembered here. `person` is whose cookie it is; `hold` keeps the next refresh out. */
  async function rememberedA(refresh: number | number[] = 200) {
    let person = { userId: "user-a", businesses: OWNER };
    const { fetch, webSessionCalls } = stubBrowser({
      person: () => person,
      webSession: { start: 200, refresh },
    });
    const answer = fetch.getMockImplementation();
    let held: Promise<void> | null = null;
    fetch.mockImplementation(async (input, init) => {
      if (!answer) throw new Error("No fetch to fall back to");
      const now = await answer(input, init);
      const wait = held;
      if (String(input).endsWith(`${WEB_SESSION_PATH}/refresh`) && wait) {
        held = null;
        await wait;
      }
      return now;
    });
    const web = createSupabaseWeb(SUPABASE_URL, PUBLISHABLE_KEY, { stayLoggedIn: true });
    await web.authClient.verifyCode(PHONE, CODE, { remember: true });
    const told: (string | null)[] = [];
    web.authClient.onSessionChange((session) => told.push(session?.userId ?? null));
    const callsTo = (path: string) =>
      webSessionCalls().filter((call) => call.path === `${WEB_SESSION_PATH}${path}`).length;
    return {
      ...web,
      told,
      refreshes: () => callsTo("/refresh"),
      logOuts: () => callsTo("/log-out"),
      cookieIs(userId: string) {
        person = { userId, businesses: OWNER };
      },
      hold() {
        let release: () => void = () => undefined;
        held = new Promise<void>((resolve) => {
          release = resolve;
        });
        return () => release();
      },
      logIn: () => web.authClient.verifyCode(PHONE, CODE, { remember: true }),
      userNow: async () => (await web.authClient.getSession())?.userId,
    };
  }

  it("Given owner A remembered and B logged in remembered in another tab, when A's call answers 401, then the tab becomes B's with no signed-out step, B's cookie is kept and refreshes go on", async () => {
    fakeClock();
    const tab = await rememberedA();
    tab.told.length = 0;
    tab.cookieIs("user-b");

    await tab.remembered.renewAfter401();
    const user = await tab.userNow();
    await vi.advanceTimersByTimeAsync(2 * HOUR);

    expect(user).toBe("user-b");
    expect(tab.told).not.toContain(null);
    expect(tab.logOuts()).toBe(0);
    expect(tab.refreshes()).toBeGreaterThanOrEqual(3);
  });

  it("Given owner A remembered and B logged in remembered in another tab, when the timed refresh runs, then the tab becomes B's and refreshes go on", async () => {
    fakeClock();
    const tab = await rememberedA();
    tab.told.length = 0;
    tab.cookieIs("user-b");

    await vi.advanceTimersByTimeAsync(HOUR);
    const user = await tab.userNow();
    const first = tab.refreshes();
    await vi.advanceTimersByTimeAsync(HOUR);

    expect(user).toBe("user-b");
    expect(tab.told).not.toContain(null);
    expect(first).toBe(1);
    expect(tab.refreshes()).toBe(2);
  });

  it("Given owner A's refresh is on its way, when A logs out and B logs in remembered and refreshes, then B asks their own refresh and A's old answer changes nothing", async () => {
    const tab = await rememberedA();
    const release = tab.hold();
    const old = tab.refresher.refreshSession();
    await vi.waitFor(() => expect(tab.refreshes()).toBe(1));
    await tab.authClient.signOut();
    tab.cookieIs("user-b");
    await tab.logIn();

    const releaseB = tab.hold();
    const ofB = tab.refresher.refreshSession();
    await vi.waitFor(() => expect(tab.refreshes()).toBe(2));
    release();
    const oldKept = await old;
    // A's old answer must not forget B's refresh: a second ask joins it.
    const joined = tab.refresher.refreshSession();
    releaseB();

    expect(oldKept).toBe(false);
    expect(await Promise.all([ofB, joined])).toEqual([true, true]);
    expect(tab.refreshes()).toBe(2);
    expect(await tab.userNow()).toBe("user-b");
  });

  it("Given owner A's refresh after a 401 is on its way, when A logs out and in again before it answers ended, then A's new session stays", async () => {
    const tab = await rememberedA(422);
    const release = tab.hold();
    const old = tab.remembered.renewAfter401();
    await vi.waitFor(() => expect(tab.refreshes()).toBe(1));
    await tab.authClient.signOut();
    await tab.logIn();
    const logOutsBefore = tab.logOuts();

    release();
    const retry = await old;

    expect(retry).toBe(false);
    expect(await tab.userNow()).toBe("user-a");
    expect(tab.logOuts()).toBe(logOutsBefore);
  });

  /**
   * A page opened with A's cookie, its first refresh still out. supabase-js has already told the
   * store "no one", so log in shows and B can log in meanwhile.
   */
  async function openingAsA(refresh = 200) {
    let person = { userId: "user-a", businesses: OWNER };
    const { fetch, webSessionCalls } = stubBrowser({
      person: () => person,
      webSession: { start: 200, refresh },
    });
    const answer = fetch.getMockImplementation();
    let release: () => void = () => undefined;
    const held = new Promise<void>((resolve) => {
      release = resolve;
    });
    fetch.mockImplementation(async (input, init) => {
      if (!answer) throw new Error("No fetch to fall back to");
      const now = await answer(input, init);
      if (String(input).endsWith(`${WEB_SESSION_PATH}/refresh`)) await held;
      return now;
    });
    const web = createSupabaseWeb(SUPABASE_URL, PUBLISHABLE_KEY, { stayLoggedIn: true });
    const store = createSessionStore(web.authClient);
    const started = store.start();
    await vi.waitFor(() => expect(webSessionCalls()).toHaveLength(1));
    await vi.waitFor(() => expect(store.state().status).toBe("signed_out"));
    person = { userId: "user-b", businesses: OWNER };
    return { ...web, store, started, release: () => release() };
  }

  it.each([
    { box: "on", remember: true, refresh: 200 },
    { box: "off", remember: false, refresh: 200 },
    { box: "off, A's refresh failed", remember: false, refresh: 503 },
  ])(
    "Given a page open whose first refresh is on its way with owner A's cookie, when owner B logs in before it answers, then B stays signed in (box $box)",
    async ({ remember, refresh }) => {
      const page = await openingAsA(refresh);
      await page.authClient.verifyCode(PHONE, CODE, { remember });

      page.release();
      await page.started;

      expect((await page.authClient.getSession())?.userId).toBe("user-b");
      expect(page.store.state()).toMatchObject({ session: { userId: "user-b" } });
      expect(page.remembered.isOn()).toBe(remember);
    },
  );

  it("Given owner A's first refresh answers while owner B's log in is on its way, when B's log in with the box off is accepted, then the tab is B's", async () => {
    const page = await openingAsA();
    page.release();
    await page.started;
    expect(page.store.state()).toMatchObject({ session: { userId: "user-a" } });

    await page.authClient.verifyCode(PHONE, CODE);

    expect((await page.authClient.getSession())?.userId).toBe("user-b");
    expect(page.store.state()).toMatchObject({ session: { userId: "user-b" } });
    expect(page.remembered.isOn()).toBe(false);
  });

  it("Given no Supabase in config, when the setup refreshes, then it fails closed", async () => {
    const refreshed = await noSessionRefresher.refreshSession();

    expect(refreshed).toBe(false);
  });
});

// Spec: agent-os/specs/2026-12-26-1140-upload-time-limits (B696), "Supabase calls".
describe("web Supabase auth client: a call that hangs (B696)", () => {
  /** Answers Supabase's calls to `path` with `answer` until `isOn` is off. Keeps their signals. */
  function hang(path: string, answer: () => Promise<Response>) {
    const listed = globalThis.fetch;
    const held = { isOn: true, signals: [] as (AbortSignal | null | undefined)[] };
    vi.stubGlobal("fetch", (input: string, init?: RequestInit) => {
      if (!held.isOn || !String(input).includes(`/auth/v1/${path}`)) return listed(input, init);
      held.signals.push(init?.signal);
      return answer();
    });
    return held;
  }
  const never = () => new Promise<Response>(() => undefined);
  const noBody = async () =>
    new Response(new ReadableStream(), { headers: { "content-type": "application/json" } });

  it.each([
    ["that never answers", never],
    ["whose body never comes", noBody],
  ])(
    "Given a refresh %s, when the limit is over, then the person stays signed in, the session is still saved, and a later refresh works",
    async (_name, answer) => {
      fakeClock();
      const { tab } = stubBrowser();
      const web = createSupabaseWeb(SUPABASE_URL, PUBLISHABLE_KEY);
      await web.authClient.verifyCode(PHONE, CODE);
      const told: (string | null)[] = [];
      web.authClient.onSessionChange((session) => told.push(session?.userId ?? null));
      const held = hang("token", answer);

      let refreshed: boolean | undefined;
      void web.refresher.refreshSession().then((isDone) => {
        refreshed = isDone;
      });
      // Each try has 10 s; supabase-js stops trying after 30 s.
      await vi.advanceTimersByTimeAsync(35_000);

      expect(refreshed).toBe(false);
      expect(held.signals.every((signal) => signal?.aborted)).toBe(true);
      expect(told).not.toContain(null);
      expect(tab.length).toBeGreaterThan(0);
      expect(await web.authClient.getSession()).toMatchObject({ userId: "user-1" });

      held.isOn = false;
      await vi.advanceTimersByTimeAsync(2 * 60_000);
      expect(await web.refresher.refreshSession()).toBe(true);
    },
  );

  it.each([
    ["never answers", never],
    ["answers with no end to its body", noBody],
  ])(
    'Given a code check that %s, when the limit is over, then it says "try again", not that the code is wrong',
    async (_name, answer) => {
      fakeClock();
      const { tab } = stubBrowser();
      const web = createSupabaseWeb(SUPABASE_URL, PUBLISHABLE_KEY);
      hang("verify", answer);

      let result: unknown;
      void web.authClient.verifyCode(PHONE, CODE).then((end) => {
        result = end;
      });
      await vi.advanceTimersByTimeAsync(10_000);

      expect(result).toEqual({ ok: false, error: "verify_failed" });
      expect(tab.length).toBe(0);
    },
  );

  it("Given a code send that never answers, when the limit is over, then it fails", async () => {
    fakeClock();
    stubBrowser();
    const web = createSupabaseWeb(SUPABASE_URL, PUBLISHABLE_KEY);
    hang("otp", never);

    let result: unknown;
    void web.authClient.sendCode(PHONE).then((end) => {
      result = end;
    });
    await vi.advanceTimersByTimeAsync(10_000);

    expect(result).toEqual({ ok: false, error: "send_failed" });
  });
});

// Spec: agent-os/specs/2026-12-26-1515-lost-answer-sign-up (B732), "A caller's stop signal".
describe("web Supabase client: a call its caller can stop (B732)", () => {
  it("Given a Supabase call with a caller's signal, when the caller stops it, then the request is stopped", async () => {
    fakeClock();
    stubBrowser();
    createSupabaseWeb(SUPABASE_URL, PUBLISHABLE_KEY);
    // auth-js passes no signal of a caller, so a table read goes through the same `fetch`.
    const supabase = clients.at(-1) as SupabaseClient;
    const listed = globalThis.fetch;
    let sent: AbortSignal | null | undefined;
    vi.stubGlobal("fetch", (input: string, init?: RequestInit) => {
      if (!String(input).includes("/rest/v1/")) return listed(input, init);
      sent = init?.signal;
      return new Promise(() => undefined);
    });
    const caller = new AbortController();
    void supabase
      .from("any")
      .select()
      .abortSignal(caller.signal)
      .then(() => undefined);
    await vi.advanceTimersByTimeAsync(1000);
    const before = sent?.aborted;

    caller.abort();

    expect(before).toBe(false);
    expect(sent?.aborted).toBe(true);
  });
});
