// B394, B396 acceptance: late answers touch only their session. The auth door in one or more
// tabs, with the real supabase-js on a model of the servers: one cookie jar where the last write to
// a name wins, sessions that die, answers that wait. Row numbers are the event order table's.
// Spec: agent-os/specs/2026-12-22-2004-web-session-order
import type { PhoneE164 } from "@jovi/shared";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { CODE, CONFIGURED, memoryStorage, OWNER } from "../../../test/auth.fake";
import {
  createSessionServers,
  type Owner,
  type SessionServers,
} from "../../../test/session-servers.fake";
import { expectLogIn, expectStays, openBrowser, settle, type Tab } from "../../../test/tabs.fake";

const SECOND = 1000;
const MINUTE = 60 * SECOND;
const HOUR = 60 * MINUTE;
const A: Owner = { userId: "user-a", phone: "+15552140101" as PhoneE164, businesses: OWNER };
const B: Owner = { userId: "user-b", phone: "+15552140102" as PhoneE164, businesses: OWNER };
/** The two values the spec names: the tab's left-over flag and the channel of a log out. */
const LEFT_OVER_FLAG = "jovi.web-session-left";
const LOG_OUT_CHANNEL = "jovi.log-out";
const REMEMBER = { remember: true };
const BOX_OFF = { remember: false };
const BOXES = [
  { box: "off", remember: false },
  { box: "on", remember: true },
];

beforeEach(() => {
  vi.useFakeTimers({
    toFake: ["Date", "setTimeout", "clearTimeout", "setInterval", "clearInterval"],
  });
  vi.setSystemTime(Date.parse("2026-12-22T15:00:00Z"));
});

afterEach(() => {
  vi.unstubAllGlobals();
  vi.useRealTimers();
  vi.restoreAllMocks();
});

function setup(config?: Record<string, string>) {
  const servers = createSessionServers([A, B], CODE);
  return { servers, ...openBrowser(servers, config) };
}

/** One tab with this person logged in. */
async function signedIn(owner: Owner, options: { remember: boolean }) {
  const browser = setup();
  const tab = await browser.openTab();
  expect(await tab.logIn(owner, options)).toBe(true);
  await settle();
  expect(tab.shows()).toBe(owner.userId);
  return { ...browser, tab };
}

/** The API answers 401 and the session is dead, so the tab's one refresh is refused too. */
async function endBy401(servers: SessionServers, tab: Tab, owner: Owner) {
  servers.kill(owner);
  servers.refuseAtApi(owner);
  await tab.callApi();
  await settle();
}

/** The device slept past the end of its access token; no timer ran. */
const sleepPastTheEnd = () => vi.setSystemTime(Date.now() + 2 * HOUR);

describe("Log out in one tab", () => {
  it.each(BOXES)(
    "Given owner A signed in with the box off, when A logs out and owner B logs in (box $box) before Supabase's log out answers, then the tab shows B, also after a reload [rows 1, 2]",
    async ({ remember }) => {
      const { servers, tab } = await signedIn(A, BOX_OFF);
      const release = servers.hold("supabase log out");
      const loggingOut = tab.logOut();
      await settle();
      await tab.logIn(B, { remember });

      release();
      await loggingOut;

      await expectStays(tab, B);
    },
  );

  it.each(BOXES)(
    "Given owner A remembered, when A presses Log out twice and B logs in (box $box) after the first answer, then log out was called once, no Supabase log out is sent for B and the tab shows B, also after a reload [rows 3, 4]",
    async ({ remember }) => {
      const { servers, tab } = await signedIn(A, REMEMBER);
      const releaseFirst = servers.hold("log-out");
      const releaseSecond = servers.hold("log-out");
      const first = tab.logOut();
      const second = tab.logOut();
      await settle();
      releaseFirst();
      await first;
      await settle();
      await tab.logIn(B, { remember });

      releaseSecond();
      await second;
      await settle();

      expect(servers.calls("log-out").map(({ body }) => body)).toEqual([{ userId: A.userId }]);
      const endedAtSupabase = servers.calls("supabase log out").map((call) => call.sessionId);
      expect(endedAtSupabase.map(servers.ownerOf)).not.toContain(B);
      await expectStays(tab, B);
    },
  );

  it.each(BOXES)(
    "Given owner A's log out is on its way, when a 401 ends A's session, B logs in (box $box) and then the log out answers, then the tab shows B, also after a reload [rows 5, 6]",
    async ({ remember }) => {
      const { servers, tab } = await signedIn(A, REMEMBER);
      const release = servers.hold("log-out");
      const loggingOut = tab.logOut();
      await settle();
      await endBy401(servers, tab, A);
      const between = tab.shows();
      await tab.logIn(B, { remember });

      release();
      await loggingOut;

      expect(servers.calls("log-out")).toHaveLength(1);
      expect(between).toBe("log_in");
      await expectStays(tab, B);
    },
  );

  it("Given owner A's log out is on its way, when a 401 ends A's session, B logs in remembered and then the log out answers 503 with A's new cookie, then the tab shows B, also after a refresh and a reload [row 7]", async () => {
    const { servers, tab } = await signedIn(A, REMEMBER);
    servers.fail("log-out", "after rotation");
    const release = servers.hold("log-out");
    const loggingOut = tab.logOut();
    await settle();
    await endBy401(servers, tab, A);
    await tab.logIn(B, REMEMBER);

    release();
    await loggingOut;

    expect(servers.calls("log-out")).toHaveLength(1);
    await expectStays(tab, B);
  });

  it("Given owner A's log out is on its way, when A's session ends, A logs in again and then the old log out answers, then A's new session stays, also after a reload [row 13]", async () => {
    const { servers, tab } = await signedIn(A, REMEMBER);
    const release = servers.hold("log-out");
    const loggingOut = tab.logOut();
    await settle();
    await endBy401(servers, tab, A);
    await tab.logIn(A, REMEMBER);
    const [newSession] = servers.alive(A);

    release();
    await loggingOut;

    expect(servers.calls("log-out")).toHaveLength(1);
    await expectStays(tab, A);
    expect(servers.alive(A)).toEqual([newSession]);
  });

  it("Given a session kept in the tab whose access token is past its end, when the person logs out, then the tab's session is gone at once and Supabase still gets a log out for that session", async () => {
    const { servers, tab } = await signedIn(A, BOX_OFF);
    const [session] = servers.alive(A);
    sleepPastTheEnd();
    const release = servers.hold("supabase refresh");

    const loggingOut = tab.logOut();
    const atThePress = { shows: tab.shows(), stored: tab.stored() };
    release();
    await loggingOut;
    await settle();

    expect(atThePress.shows).toBe("log_in");
    expect(atThePress.stored).not.toContain("refresh-token-");
    expect(servers.calls("supabase log out").map((call) => call.sessionId)).toContain(session);
    expect(servers.alive(A)).toEqual([]);
    expect(tab.stored()).not.toContain("refresh-token-");
    await expectLogIn(tab);
  });

  it.each([
    { kept: "in the tab", remember: false },
    { kept: "remembered", remember: true },
  ])(
    "Given a session kept $kept, when a 401 ends it, then the log in page shows and `endWebSession` is not called",
    async ({ remember }) => {
      const { servers, tab } = await signedIn(A, { remember });

      await endBy401(servers, tab, A);

      expect(tab.shows()).toBe("log_in");
      expect(servers.calls("log-out")).toEqual([]);
      await expectLogIn(tab);
    },
  );

  it.each([401, 403] as const)(
    "Given a session kept in the tab, when Supabase answers its log out %s, then it is refreshed in memory and logged out once more",
    async (status) => {
      const { servers, tab } = await signedIn(A, BOX_OFF);
      servers.refuseAtSupabase(A, status);

      const outcome = await tab.logOut();
      await settle();

      const tokens = servers.calls("supabase log out").map(({ token }) => token);
      expect(outcome).toBe("done");
      expect(servers.calls("supabase refresh")).toHaveLength(1);
      expect(tokens).toHaveLength(2);
      expect(tokens[1]).not.toBe(tokens[0]);
      expect(servers.alive(A)).toEqual([]);
      expect(tab.stored()).not.toContain("refresh-token-");
      await expectLogIn(tab);
    },
  );

  it("Given a session kept in the tab, when Supabase answers its log out 403 and refuses the refresh, then it counts as ended", async () => {
    const { servers, tab } = await signedIn(A, BOX_OFF);
    servers.refuseAtSupabase(A, 403);
    servers.kill(A);

    const outcome = await tab.logOut();
    await settle();

    expect(outcome).toBe("done");
    expect(servers.calls("supabase refresh")).toHaveLength(1);
    expect(servers.calls("supabase log out")).toHaveLength(1);
    await expectLogIn(tab);
  });
});

describe("A late refresh in one tab", () => {
  /** A remembered, their refresh on its way, then A logged out. */
  async function loggedOutWithRefreshOut(answers: 200 | 422 = 200) {
    const opened = await signedIn(A, REMEMBER);
    if (answers === 422) opened.servers.kill(A);
    const release = opened.servers.hold("refresh");
    const refreshing = opened.tab.refresh();
    await settle();
    const outcome = await opened.tab.logOut();
    await settle();
    expect(outcome).toBe("done");
    const land = async () => {
      release();
      await refreshing;
      await settle();
    };
    return { ...opened, land };
  }

  it.each([200, 422] as const)(
    "Given owner A's refresh is on its way, when A logs out, B logs in remembered and then the refresh answers %s, then the tab shows B, also after a refresh and a reload [rows 8, 9]",
    async (status) => {
      const { tab, land } = await loggedOutWithRefreshOut(status);
      await tab.logIn(B, REMEMBER);

      await land();

      await expectStays(tab, B);
    },
  );

  it("Given owner A's refresh is on its way, when A logs out and then the refresh answers 200, then the log in page shows, also after a reload [row 10]", async () => {
    const { tab, land } = await loggedOutWithRefreshOut();

    await land();

    await expectLogIn(tab);
  });

  it("Given owner A's refresh is on its way, when A logs out, B logs in with the box off and then the refresh answers 200, then the tab shows B, also after a reload [row 11]", async () => {
    const { tab, land } = await loggedOutWithRefreshOut();
    await tab.logIn(B, BOX_OFF);

    await land();

    await expectStays(tab, B);
  });

  it("Given owner A's late cookie is in the browser, when B logs out, then the log in page shows, also after a reload [row 12]", async () => {
    const { tab, land } = await loggedOutWithRefreshOut();
    await tab.logIn(B, REMEMBER);
    await land();

    const outcome = await tab.logOut();

    expect(outcome).toBe("done");
    await expectLogIn(tab);
  });

  /** The page opens again with A's cookie and its first refresh is out; log in shows meanwhile. */
  async function openingWithAsCookie() {
    const opened = await signedIn(A, REMEMBER);
    const asked = opened.servers.calls("refresh").length;
    const release = opened.servers.hold("refresh");
    await opened.tab.reload({ wait: false });
    expect(opened.servers.calls("refresh")).toHaveLength(asked + 1);
    expect(opened.tab.shows()).toBe("log_in");
    return { ...opened, release };
  }

  it.each(BOXES)(
    "Given a page open whose first refresh is on its way with owner A's cookie, when B logs in (box $box) before it answers, then the tab shows B, also after a reload [rows 14, 15]",
    async ({ remember }) => {
      const { tab, release } = await openingWithAsCookie();
      await tab.logIn(B, { remember });

      release();

      await expectStays(tab, B);
    },
  );

  it("Given that page and B logged in with the box off, when B logs out, then A's remembered session was not ended [row 17]", async () => {
    const { servers, tab, release } = await openingWithAsCookie();
    const ofA = servers.alive(A);
    await tab.logIn(B, BOX_OFF);
    release();
    await settle();

    const outcome = await tab.logOut();
    await settle();

    expect(outcome).toBe("done");
    expect(tab.shows()).toBe("log_in");
    expect(servers.calls("log-out").map(({ body }) => body)).toEqual([{ userId: B.userId }]);
    expect(servers.alive(A)).toEqual(ofA);
    await tab.reload();
    expect(tab.shows()).toBe(A.userId);
  });

  it.each([
    { box: "off", remember: false, answer: "OK" },
    { box: "off", remember: false, answer: "refused" },
    { box: "on", remember: true, answer: "OK" },
    { box: "on", remember: true, answer: "refused" },
  ])(
    "Given owner A's tab session is still opening with a token past its end, when B logs in (box $box) and then Supabase answers A's refresh, $answer, then the tab shows B, also after a reload [rows 18, 19]",
    async ({ remember, answer }) => {
      const { servers, tab } = await signedIn(A, BOX_OFF);
      sleepPastTheEnd();
      if (answer === "refused") servers.kill(A);
      const release = servers.hold("supabase refresh");
      await tab.reload({ wait: false });
      expect(servers.calls("supabase refresh")).toHaveLength(1);

      // supabase-js may keep the log in waiting for its own start, so it is not awaited yet.
      const loggingIn = tab.logIn(B, { remember });
      await settle();
      release();

      expect(await loggingIn).toBe(true);
      await expectStays(tab, B);
    },
  );

  it("Given owner A's tab session is still opening and Supabase never answers A's refresh, when B logs in, then B is signed in after the limit [rows 18, 19]", async () => {
    const { servers, tab } = await signedIn(A, BOX_OFF);
    sleepPastTheEnd();
    servers.hold("supabase refresh");
    servers.hold("supabase refresh");
    servers.hold("supabase refresh");
    await tab.reload({ wait: false });

    const loggingIn = tab.logIn(B, BOX_OFF);
    // Each try has 10 s; supabase-js stops trying after 30 s.
    await vi.advanceTimersByTimeAsync(35 * SECOND);

    expect(tab.shows()).toBe(B.userId);
    expect(await loggingIn).toBe(true);
  });
});

describe("A log in that Supabase never answers", () => {
  it.each(["the code", "the password log in's session"])(
    "Given Supabase never answers %s, when the limit passes, then that log in fails and the next one works",
    async (asked) => {
      const { servers, openTab } = setup();
      const tab = await openTab();
      servers.hold("supabase other");
      const outcomes: boolean[] = [];
      const first =
        asked === "the code"
          ? tab.logInByCode(A, CODE).then(({ ok }) => ok)
          : tab.logIn(A, BOX_OFF);
      void first.then((isIn) => outcomes.push(isIn));
      const second = tab.logIn(B, BOX_OFF);
      await vi.advanceTimersByTimeAsync(11 * SECOND);

      expect(outcomes).toEqual([false]);
      expect(tab.shows()).toBe(B.userId);
      expect(await second).toBe(true);
      await expectStays(tab, B);
    },
  );
});

describe("Log out always ends the cookie", () => {
  it.each(["failed", "was late"])(
    "Given a remembered owner whose page open %s, when they log in again with the box off, reload and log out, then the log in page shows, also after a reload [row 16]",
    async (open) => {
      const { servers, tab } = await signedIn(A, REMEMBER);
      if (open === "failed") servers.fail("refresh", 503);
      const release = open === "failed" ? () => undefined : servers.hold("refresh");
      await tab.reload({ wait: false });
      servers.fail("refresh", "none");
      await tab.logIn(A, BOX_OFF);
      release();
      await settle();
      await tab.reload();
      expect(tab.shows()).toBe(A.userId);

      const outcome = await tab.logOut();

      expect(outcome).toBe("done");
      await expectLogIn(tab);
    },
  );

  /** B's log in set the cookie, but its answer was lost: kept in the tab, left-over flag up. */
  async function startAnswerLost() {
    const browser = setup();
    const tab = await browser.openTab();
    browser.servers.fail("start", "lost");
    await tab.logIn(B, REMEMBER);
    await settle();
    browser.servers.fail("start", "none");
    expect(tab.shows()).toBe(B.userId);
    return { ...browser, tab };
  }

  it("Given a log in whose `startWebSession` set the cookie but its answer was lost, when the person logs out, then the log in page shows, also after a reload [row 20]", async () => {
    const { servers, tab } = await startAnswerLost();

    const outcome = await tab.logOut();

    expect(outcome).toBe("done");
    expect(servers.calls("log-out").map(({ body }) => body)).toEqual([{ userId: B.userId }]);
    await expectLogIn(tab);
  });

  it.each([
    { down: "the API", route: "log-out" },
    { down: "Supabase", route: "supabase log out" },
  ] as const)(
    "Given a tab-only session with the left-over flag, when log out can't reach $down, then the person stays signed in and the retry line shows",
    async ({ route }) => {
      const { servers, tab } = await startAnswerLost();
      servers.fail(route, "network");

      const outcome = await tab.logOut();
      await settle();
      const after = tab.shows();
      servers.fail(route, "none");
      const retry = await tab.logOut();

      expect(outcome).toBe("failed");
      expect(after).toBe(B.userId);
      expect(retry).toBe("done");
      await expectLogIn(tab);
    },
  );

  it("Given a tab-only session with the left-over flag, when `endWebSession` fails, then Supabase gets no log out, so the session and the flag stay for the retry", async () => {
    const { servers, tab } = await startAnswerLost();
    servers.fail("log-out", 503);

    const outcome = await tab.logOut();
    await settle();

    expect(outcome).toBe("failed");
    expect(servers.calls("supabase log out")).toEqual([]);
    expect(servers.alive(B)).toHaveLength(1);
    expect(tab.storage.getItem(LEFT_OVER_FLAG)).toBe("1");
    expect(tab.shows()).toBe(B.userId);
  });

  it("Given owner A's remembered session could not be opened and B logged in with the box off and out, when A logs in with the box off and `endWebSession` fails, then A stays signed in: B's log out said nothing of A's cookie", async () => {
    const { servers, tab } = await signedIn(A, REMEMBER);
    servers.fail("refresh", 503);
    await tab.reload();
    await tab.logIn(B, BOX_OFF);
    expect(await tab.logOut()).toBe("done");
    await tab.logIn(A, BOX_OFF);
    servers.fail("log-out", "network");

    const outcome = await tab.logOut();

    expect(outcome).toBe("failed");
    expect(tab.shows()).toBe(A.userId);
  });

  it("Given a log out with no flag whose `endWebSession` failed, when the person logs in again with the box off and it fails again, then they stay signed in and the retry line shows", async () => {
    const { servers, tab } = await signedIn(A, BOX_OFF);
    servers.fail("log-out", 503);
    expect(await tab.logOut()).toBe("done");
    await tab.logIn(A, BOX_OFF);

    const outcome = await tab.logOut();
    const after = tab.shows();
    servers.fail("log-out", "none");
    const retry = await tab.logOut();

    expect([outcome, after, retry]).toEqual(["failed", A.userId, "done"]);
    await expectLogIn(tab);
  });

  it.each(["OK", "network"] as const)(
    "Given a page open that answered 422, when a person logs in with the box off and logs out, then `endWebSession` is called with their id and the log in page shows at once, also when that call fails (%s)",
    async (answer) => {
      const { servers, tab } = await signedIn(A, BOX_OFF);
      if (answer === "network") servers.fail("log-out", "network");
      const release = servers.hold("log-out");

      const loggingOut = tab.logOut();
      const atThePress = tab.shows();
      release();
      const outcome = await loggingOut;
      await settle();

      expect(servers.calls("log-out").map(({ body }) => body)).toEqual([{ userId: A.userId }]);
      expect(atThePress).toBe("log_in");
      expect(outcome).toBe("done");
      expect(tab.shows()).toBe("log_in");
    },
  );

  it("Given stay logged in off in the config, when a person logs out, then no cookie route is called", async () => {
    const { servers, openTab } = setup(CONFIGURED);
    const tab = await openTab();
    await tab.logIn(A, BOX_OFF);

    await tab.logOut();
    await expectLogIn(tab);

    expect(servers.calls("supabase log out")).toHaveLength(1);
    for (const route of ["start", "refresh", "log-out"] as const) {
      expect(servers.calls(route)).toEqual([]);
    }
  });

  /** B's `startWebSession` hangs until the 10 s limit. */
  async function startHung() {
    const browser = setup();
    const tab = await browser.openTab();
    const release = browser.servers.hold("start");
    const loggingIn = tab.logIn(B, REMEMBER);
    await vi.advanceTimersByTimeAsync(9 * SECOND);
    const before = tab.shows();
    await vi.advanceTimersByTimeAsync(2 * SECOND);
    return { ...browser, tab, before, loggingIn, release };
  }

  it("Given `startWebSession` has not answered for 10 s, when the limit passes, then the person is signed in on the tab with the left-over flag", async () => {
    const { tab, before, loggingIn } = await startHung();

    expect(before).toBe("log_in");
    expect(tab.shows()).toBe(B.userId);
    expect(await loggingIn).toBe(true);
    expect(tab.stored()).toContain("refresh-token-");
    expect(tab.storage.getItem(LEFT_OVER_FLAG)).toBe("1");
  });

  it("Given that person logs out and then the late 200 lands, then the log in page shows, also after a reload [row 31]", async () => {
    const { tab, release } = await startHung();
    expect(tab.shows()).toBe(B.userId);
    const outcome = await tab.logOut();

    release();

    expect(outcome).toBe("done");
    await expectLogIn(tab);
  });

  it("Given `endWebSession` has not answered for 10 s, when a remembered person logs out, then they stay signed in, the retry line shows and a new press sends a new call", async () => {
    const { servers, tab } = await signedIn(A, REMEMBER);
    servers.hold("log-out");
    const outcomes: string[] = [];
    const pressed = tab.logOut().then((outcome) => outcomes.push(outcome));
    await vi.advanceTimersByTimeAsync(9 * SECOND);
    const before = [...outcomes];

    await vi.advanceTimersByTimeAsync(2 * SECOND);
    const after = [...outcomes];
    const shown = tab.shows();
    const again = after.length > 0 ? await tab.logOut() : "still waiting";
    void pressed;

    expect(before).toEqual([]);
    expect(after).toEqual(["failed"]);
    expect(shown).toBe(A.userId);
    expect(again).toBe("done");
    expect(servers.calls("log-out")).toHaveLength(2);
  });

  it("Given a log in with the box on, when `startWebSession` has not answered, then no one is signed in on the tab yet, and one person is told to the page once it has", async () => {
    const { servers, openTab } = setup();
    const tab = await openTab();
    const release = servers.hold("start");
    tab.told.length = 0;

    const loggingIn = tab.logIn(B, REMEMBER);
    await settle();
    const whileOut = { shows: tab.shows(), told: tab.told.filter((one) => one !== null) };
    release();
    await loggingIn;
    await settle();

    expect(whileOut).toEqual({ shows: "log_in", told: [] });
    expect(tab.told.filter((one) => one !== null)).toEqual([B.userId]);
    expect(tab.shows()).toBe(B.userId);
  });
});

describe("Two tabs", () => {
  /** A second tab of the browser, with this person logged in. */
  async function secondTab(
    { openTab }: Pick<ReturnType<typeof setup>, "openTab">,
    owner: Owner,
    options: { remember: boolean },
  ) {
    const tab = await openTab();
    await tab.logIn(owner, options);
    await settle();
    return tab;
  }

  // The draft and the open form: session-end.dom.test.tsx.
  it.each(["logs in", "refreshes", "logs out"])(
    "Given owner A in a box-off tab, when B %s in another tab, then this tab still shows A, also after a reload [row 21]",
    async (event) => {
      const { tab, ...browser } = await signedIn(A, BOX_OFF);
      tab.told.length = 0;

      const other = await secondTab(browser, B, BOX_OFF);
      if (event === "refreshes") expect(await other.refresh()).toBe(true);
      if (event === "logs out") await other.logOut();
      await settle();

      expect(tab.told.filter((one) => one !== A.userId)).toEqual([]);
      await expectStays(tab, A);
    },
  );

  it("Given no one signed in on a tab, when B logs in with the box off in another tab, then this tab still shows log in", async () => {
    const browser = setup();
    const tab = await browser.openTab();

    const other = await secondTab(browser, B, BOX_OFF);

    expect(other.shows()).toBe(B.userId);
    await expectLogIn(tab);
  });

  it.each(["its own log in", "a copied tab"])(
    "Given owner A in two box-off tabs (%s), when A logs out in one, then the other shows log in, also after a reload, and its own session is ended at Supabase [row 22]",
    async (kind) => {
      const { tab, ...browser } = await signedIn(A, BOX_OFF);
      const copy = memoryStorage();
      for (let index = 0; index < tab.storage.length; index += 1) {
        const key = tab.storage.key(index) ?? "";
        copy.setItem(key, tab.storage.getItem(key) ?? "");
      }
      const other =
        kind === "a copied tab"
          ? await browser.openTab({ storage: copy })
          : await secondTab(browser, A, BOX_OFF);
      expect([tab.shows(), other.shows()]).toEqual([A.userId, A.userId]);

      await other.logOut();

      await expectLogIn(tab);
      expect(browser.servers.alive(A)).toEqual([]);
      // Only the tab where the button was pressed calls the cookie route.
      expect(browser.servers.calls("log-out")).toHaveLength(1);
    },
  );

  it("Given owner A in a box-off tab and a log out message of A from before that log in, when it arrives, then A stays signed in; both times are the device's clock, also after a reload", async () => {
    const browser = setup();
    // The servers' clock is behind: the token says that A logged in before the message.
    browser.servers.setClockSkew(-10 * MINUTE);
    const tab = await secondTab(browser, A, BOX_OFF);
    const logInAt = Date.now();
    const tell = async (pressedAt: number) => {
      browser.send(LOG_OUT_CHANNEL, { userId: A.userId, pressedAt });
      await settle();
    };

    await tell(logInAt - MINUTE);
    const afterOld = tab.shows();
    await tab.reload();
    await tell(logInAt - MINUTE);
    const afterReload = tab.shows();
    await tell(Date.now());

    expect([afterOld, afterReload]).toEqual([A.userId, A.userId]);
    // The message is heard: one from after the log in ends it.
    await expectLogIn(tab);
  });

  /** A in two box-off tabs; the second reloads with a token past its end and its refresh is out. */
  async function secondTabOpening() {
    const { tab, ...browser } = await signedIn(A, BOX_OFF);
    const other = await secondTab(browser, A, BOX_OFF);
    const loggedInAt = Date.now();
    sleepPastTheEnd();
    const release = browser.servers.hold("supabase refresh");
    await other.reload({ wait: false });
    expect(browser.servers.calls("supabase refresh")).toHaveLength(1);
    return { ...browser, tab, other, loggedInAt, release };
  }

  it("Given owner A in two box-off tabs and the second is still opening, when A logs out in the first and then the second's refresh answers, then the second shows log in, also after a reload, and its own session is ended at Supabase [row 34]", async () => {
    const { servers, tab, other, release } = await secondTabOpening();
    await tab.logOut();

    release();

    await expectLogIn(other);
    await expectLogIn(tab);
    expect(servers.alive(A)).toEqual([]);
  });

  it("Given a box-off tab of owner A that is still opening, when a log out message of A from before that log in or one of B arrives, then A stays signed in", async () => {
    const { send, other, loggedInAt, release } = await secondTabOpening();
    send(LOG_OUT_CHANNEL, { userId: A.userId, pressedAt: loggedInAt - MINUTE });
    send(LOG_OUT_CHANNEL, { userId: B.userId, pressedAt: Date.now() });
    await settle();

    release();

    await expectStays(other, A);
  });

  it("Given a box-off session with no saved log in time, when a log out message of that person arrives, then it ends", async () => {
    const { tab, ...browser } = await signedIn(A, BOX_OFF);
    // As a log in from before this change left it: only supabase-js's own value.
    const storage = memoryStorage();
    const key = Array.from(
      { length: tab.storage.length },
      (_, at) => tab.storage.key(at) ?? "",
    ).find((one) => one.endsWith("-auth-token"));
    storage.setItem(key ?? "", tab.storage.getItem(key ?? "") ?? "");
    const older = await browser.openTab({ storage });
    expect(older.shows()).toBe(A.userId);

    browser.send(LOG_OUT_CHANNEL, { userId: A.userId, pressedAt: Date.now() - HOUR });

    await expectLogIn(older);
  });

  it("Given owner A in two box-off tabs and no network, when A logs out in one, then both show log in, also after a reload [row 33]", async () => {
    const { tab, ...browser } = await signedIn(A, BOX_OFF);
    const other = await secondTab(browser, A, BOX_OFF);
    tab.goOffline();
    other.goOffline();

    await tab.logOut();

    await expectLogIn(tab);
    await expectLogIn(other);
  });

  it("Given a tab that opened with 422, when A logs in remembered in another tab, then logs in here with the box off and logs out, then a reload shows log in [row 29]", async () => {
    const browser = setup();
    const tab = await browser.openTab();
    const other = await secondTab(browser, A, REMEMBER);
    await tab.logIn(A, BOX_OFF);
    await settle();

    await tab.logOut();

    await expectLogIn(tab);
    await other.reload();
    expect(other.shows()).toBe("log_in");
  });

  it("Given a 401 in A's remembered tab whose refresh is on its way, when A logs in remembered in another tab and the refresh answers 422, then the new log in stays, also after a reload of both tabs [row 30]", async () => {
    const { tab, ...browser } = await signedIn(A, REMEMBER);
    const release = browser.servers.hold("refresh");
    browser.servers.kill(A);
    browser.servers.refuseAtApi(A);
    const calling = tab.callApi();
    await settle();
    const other = await secondTab(browser, A, REMEMBER);

    release();
    await calling;
    await settle();

    expect(tab.shows()).toBe("log_in");
    expect(browser.servers.alive(A)).toHaveLength(1);
    await expectStays(other, A);
    await tab.reload();
    expect(tab.shows()).toBe(A.userId);
  });

  it.each(BOXES)(
    "Given owner A in a stale tab (box $box) and B logged in remembered in another tab, when A logs out, then B's tab stays signed in, also after a refresh and a reload [rows 23, 24]",
    async ({ remember }) => {
      const { tab, ...browser } = await signedIn(A, { remember });
      const other = await secondTab(browser, B, REMEMBER);

      const outcome = await tab.logOut();
      await settle();

      expect(outcome).toBe("done");
      expect(tab.shows()).toBe("log_in");
      await expectStays(other, B);
      await tab.reload();
      expect(tab.shows()).toBe(B.userId);
    },
  );

  it.each(["refreshes", "gets a 401"])(
    "Given owner A remembered and B logged in remembered in another tab, when A's tab %s, then it becomes B's with no signed-out step [row 25]",
    async (event) => {
      const { tab, ...browser } = await signedIn(A, REMEMBER);
      const other = await secondTab(browser, B, REMEMBER);
      tab.told.length = 0;

      if (event === "refreshes") await tab.refresh();
      else {
        browser.servers.refuseAtApi(A);
        await tab.callApi();
      }
      await settle();

      expect(tab.told).not.toContain(null);
      await expectStays(tab, B);
      await expectStays(other, B);
    },
  );

  it("Given owner A's refresh is on its way in one tab, when B logs in remembered in another tab and then it answers 200, then both tabs show B after a reload [row 26]", async () => {
    const { tab, ...browser } = await signedIn(A, REMEMBER);
    const release = browser.servers.hold("refresh");
    const refreshing = tab.refresh();
    await settle();
    const other = await secondTab(browser, B, REMEMBER);

    release();
    await refreshing;
    await settle();

    // No signed-out step: A's tab keeps A until its next refresh.
    expect(tab.shows()).toBe(A.userId);
    await tab.refresh();
    await expectStays(tab, B);
    await expectStays(other, B);
  });

  /** A logged in first, but A's `startWebSession` answers after B's. */
  async function startsAnswerOutOfOrder() {
    const browser = setup();
    const tab = await browser.openTab();
    const other = await browser.openTab();
    const release = browser.servers.hold("start");
    const loggingIn = tab.logIn(A, REMEMBER);
    await settle();
    await other.logIn(B, REMEMBER);
    release();
    await loggingIn;
    await settle();
    return { ...browser, tab, other };
  }

  it("Given owner A logged in before B in two tabs, when A's `startWebSession` answers after B's, then both tabs show B after a reload [row 27]", async () => {
    const { tab, other } = await startsAnswerOutOfOrder();
    expect([tab.shows(), other.shows()]).toEqual([A.userId, B.userId]);

    await tab.reload();
    await other.reload();

    expect([tab.shows(), other.shows()]).toEqual([B.userId, B.userId]);
  });

  it("Given owner A logged in before B in two tabs and A's `startWebSession` answered after B's, when B logs out, then a reload shows log in [row 28]", async () => {
    const { tab, other } = await startsAnswerOutOfOrder();

    const outcome = await other.logOut();

    expect(outcome).toBe("done");
    await expectLogIn(other);
    await tab.reload();
    expect(tab.shows()).toBe("log_in");
  });
});
