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
    // B's cookie waits for A's answer to land, or A's would overwrite it.
    const logIn = tab.logIn();
    release();
    const oldKept = await old;
    await logIn;

    const releaseB = tab.hold();
    const ofB = tab.refresher.refreshSession();
    await vi.waitFor(() => expect(tab.refreshes()).toBe(2));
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
      const logIn = page.authClient.verifyCode(PHONE, CODE, { remember });
      // Box off: done before A's answer. Box on: the cookie waits for it, B already shows.
      if (!remember) await logIn;
      await vi.waitFor(() =>
        expect(page.store.state()).toMatchObject({ session: { userId: "user-b" } }),
      );

      page.release();
      await page.started;
      await logIn;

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

// B390: agent-os/specs/2026-12-22-1100-clear-reads-on-sign-out. The page can drop a late answer,
// but the browser still takes its Set-Cookie, so the stub here keeps a cookie jar: last write wins.
describe("web Supabase auth client: a cookie answer that lands late (B390)", () => {
  type Call = "" | "/refresh" | "/log-out";

  /** Owner A remembered on a tab with a cookie jar. `hold` keeps the next answer of a call out. */
  async function tabWithJar() {
    fakeClock();
    let person = "user-a";
    let jar: string | null = null;
    let tokens = 300;
    let endNextRefresh = false;
    const sent: string[] = [];
    /** Logged out on the server: a cookie of theirs that lands later is dead. */
    const loggedOut = new Set<string | null>();
    const holds = new Map<Call, Promise<void>>();
    const { fetch } = stubBrowser({ person: () => ({ userId: person, businesses: OWNER }) });
    const others = fetch.getMockImplementation();

    /** Whose session the call is about: the bearer's for start, the cookie's for refresh. */
    const personOf = (call: Call, bearer: string | null): string | null => {
      if (call === "") return JSON.parse(atob((bearer ?? "").split(".")[1] ?? "")).sub;
      const who = endNextRefresh || loggedOut.has(jar) ? null : jar;
      endNextRefresh = false;
      return who;
    };
    /** Read when asked; the cookie it sets is written when the answer lands. */
    const cookieAnswer = (call: Call, bearer: string | null) => {
      if (call === "/log-out") {
        loggedOut.add(jar);
        return { cookie: null, response: new Response(null, { status: 204 }) };
      }
      const cookie = personOf(call, bearer);
      if (cookie === null) {
        const error = { code: "session_invalid", message: "Log in again" };
        return { cookie, response: Response.json({ error }, { status: 422 }) };
      }
      tokens += 1;
      const accessToken = webTokenWith(OWNER, tokens, cookie);
      const expiresAt = new Date(Date.now() + HOUR).toISOString();
      return { cookie, response: Response.json({ accessToken, expiresAt }) };
    };
    fetch.mockImplementation(async (input, init) => {
      const url = String(input instanceof Request ? input.url : input);
      const at = url.indexOf(WEB_SESSION_PATH);
      if (at < 0) {
        if (!others) throw new Error("No fetch to fall back to");
        return others(input, init);
      }
      const call = url.slice(at + WEB_SESSION_PATH.length) as Call;
      sent.push(call);
      const answer = cookieAnswer(call, new Headers(init?.headers).get("authorization"));
      const held = holds.get(call);
      holds.delete(call);
      await held;
      jar = answer.cookie;
      return answer.response;
    });

    const open = () => createSupabaseWeb(SUPABASE_URL, PUBLISHABLE_KEY, { stayLoggedIn: true });
    const web = open();
    await web.authClient.verifyCode(PHONE, CODE, { remember: true });
    sent.length = 0;
    return {
      ...web,
      sent,
      cookie: () => jar,
      endNextRefresh: () => {
        endNextRefresh = true;
      },
      hold(call: Call) {
        let release: () => void = () => undefined;
        holds.set(call, new Promise<void>((resolve) => (release = resolve)));
        return () => release();
      },
      logInAsB(remember = true) {
        person = "user-b";
        return web.authClient.verifyCode(PHONE, CODE, { remember });
      },
      userNow: async () => (await web.authClient.getSession())?.userId,
      /** The same tab opened again: sessionStorage and the cookie stay, memory goes. */
      userAfterReload: async () => (await open().authClient.getSession())?.userId,
    };
  }

  /** Lets everything that waits for no timer finish. */
  const settle = () => vi.advanceTimersByTimeAsync(10);

  it.each([
    { answer: "a new token", ends: false },
    { answer: "ended", ends: true },
  ])(
    "Given owner A's refresh is on its way, when A logs out, B logs in remembered and A's answer ($answer) lands late, then the cookie is B's, also after a refresh and a reload",
    async ({ ends }) => {
      const tab = await tabWithJar();
      if (ends) tab.endNextRefresh();
      const release = tab.hold("/refresh");
      const old = tab.refresher.refreshSession();
      await settle();
      await tab.authClient.signOut();

      const logIn = tab.logInAsB();
      await settle();
      release();
      await old;
      await logIn;

      expect(tab.cookie()).toBe("user-b");
      expect(tab.remembered.isOn()).toBe(true);
      expect(await tab.refresher.refreshSession()).toBe(true);
      expect(await tab.userNow()).toBe("user-b");
      expect(await tab.userAfterReload()).toBe("user-b");
    },
  );

  it.each(["a 401 whose refresh answered ended", "Log out"])(
    "Given owner A's session is ending on the server (%s), when B logs in remembered before it answers, then B stays signed in and keeps the cookie",
    async (way) => {
      const tab = await tabWithJar();
      const release = tab.hold("/log-out");
      if (way !== "Log out") tab.endNextRefresh();
      const ending = way === "Log out" ? tab.authClient.signOut() : tab.remembered.renewAfter401();
      await settle();

      const logIn = tab.logInAsB();
      await settle();
      release();
      await ending;
      await logIn;

      expect(tab.cookie()).toBe("user-b");
      expect(tab.remembered.isOn()).toBe(true);
      expect(await tab.userAfterReload()).toBe("user-b");
    },
  );

  it("Given owner A's Log out is on its way, when B logs in with the box off before it answers, then B stays signed in", async () => {
    const tab = await tabWithJar();
    const told: (string | null)[] = [];
    const release = tab.hold("/log-out");
    const ending = tab.authClient.signOut();
    await settle();
    await tab.logInAsB(false);
    tab.authClient.onSessionChange((session) => told.push(session?.userId ?? null));

    release();
    await ending;
    await settle();

    expect(told).not.toContain(null);
    expect(await tab.userNow()).toBe("user-b");
  });

  it("Given owner A's refresh never answers, when B logs in remembered, then the log in ends within 3 s, tab-only, and A's answer after it changes nothing for B", async () => {
    const tab = await tabWithJar();
    const release = tab.hold("/refresh");
    const old = tab.refresher.refreshSession();
    await settle();
    await tab.authClient.signOut();
    let done = false;

    const logIn = tab.logInAsB().then((result) => {
      done = true;
      return result;
    });
    await vi.advanceTimersByTimeAsync(2900);
    const early = done;
    const userWhileWaiting = await tab.userNow();
    await vi.advanceTimersByTimeAsync(200);

    expect(early).toBe(false);
    expect(userWhileWaiting).toBe("user-b");
    expect(done).toBe(true);
    expect((await logIn).ok).toBe(true);
    expect(tab.sent).not.toContain("");
    release();
    await old;
    expect(tab.remembered.isOn()).toBe(false);
    expect(await tab.userNow()).toBe("user-b");
    expect(await tab.refresher.refreshSession()).toBe(true);
    expect(await tab.userNow()).toBe("user-b");
    expect(await tab.userAfterReload()).toBe("user-b");
  });

  it.each([
    { when: "waits for A's refresh", held: "/refresh" as const, starts: 0 },
    { when: "is on its way to the cookie", held: "" as const, starts: 1 },
  ])(
    "Given B's remembered log in $when, when B logs out first, then B is not signed back in and no cookie of B is left",
    async ({ held, starts }) => {
      const tab = await tabWithJar();
      const release = tab.hold(held);
      const old = held === "/refresh" ? tab.refresher.refreshSession() : null;
      await settle();
      await tab.authClient.signOut();
      const logIn = tab.logInAsB();
      await settle();

      await tab.authClient.signOut();
      release();
      await old;
      await logIn;

      expect(tab.sent.filter((call) => call === "")).toHaveLength(starts);
      expect(tab.cookie()).not.toBe("user-b");
      expect(tab.remembered.isOn()).toBe(false);
      expect(await tab.userNow()).toBeUndefined();
    },
  );
});
