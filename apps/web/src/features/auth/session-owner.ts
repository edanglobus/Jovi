// The one owner of who is signed in on this tab, and the only writer of the tab's session (B394,
// B396, spec 2026-12-22-2004-web-session-order). A session is kept in the tab, or ("Stay logged
// in", B118) in the API's HttpOnly cookie with only the access token here, in memory.
// Each log in and end starts a new run. An answer asked in another run is dropped, so a late one
// touches only the session it was asked for.
import type { AuthSession, WebAccess } from "@jovi/shared";
import type { TabSession, TabTokens } from "./tab-session";
import type { WebRefresh, WebSessionApi } from "./web-session";

/** Ask for a new access token this long before the old one expires. */
const REFRESH_EARLY_MS = 60 * 1000;
/** After a refresh that failed for a reason other than a dead session. */
const REFRESH_RETRY_MS = 30 * 1000;
/** Tells this person's other box-off tabs who pressed Log out, and when. */
const LOG_OUT_CHANNEL = "jovi.log-out";

/** What the owner needs from supabase-js. */
export interface OwnerClient {
  /** The tab's session, refreshed if needed. */
  readTab(): Promise<AuthSession | null>;
  /** Ends a session by its own tokens, never by what the tab holds now. False: it may live on. */
  endAtSupabase(tokens: TabTokens): Promise<boolean>;
  /** B277: the cookie, not supabase-js, owns a remembered refresh token (reuse ends the session). */
  stopAutoRefresh(): Promise<void>;
  /** Starts it again if it was stopped. */
  resumeAutoRefresh(): Promise<void>;
  /** Realtime carries this token; none: the client's own. */
  setRealtimeToken(accessToken?: string): void;
}

interface Current {
  session: AuthSession;
  keptIn: "tab" | "cookie";
  /** Dead after Log out was pressed (B442): the data and tokens are gone, only the retry is left. */
  isEmptied?: boolean;
}
/** The small card in place of the app: Log out is on its way, or failed and can be tried again. */
export type LogOutCardState = "leaving" | "failed" | null;
interface NewSession extends AuthSession {
  refreshToken: string;
}
interface LogOutMessage {
  userId: string;
  pressedAt: number;
}

/** The `sub` claim (display only: the API checks every call). */
function userIdOf(accessToken: string): string {
  try {
    const part = (accessToken.split(".")[1] ?? "").replace(/-/g, "+").replace(/_/g, "/");
    const sub: unknown = JSON.parse(atob(part)).sub;
    return typeof sub === "string" ? sub : "";
  } catch {
    return "";
  }
}

export function createSessionOwner(deps: {
  client: OwnerClient;
  api: WebSessionApi;
  tab: TabSession;
  stayLoggedIn: boolean;
}) {
  const { api, client, stayLoggedIn, tab } = deps;
  const listeners = new Set<(session: AuthSession | null) => void>();
  let run = 0;
  let current: Current | null = null;
  /** The browser may remember a session: true until the API says that none is left. */
  let leftOver = stayLoggedIn;
  let timer: ReturnType<typeof setTimeout> | undefined;
  let refreshing: Promise<WebRefresh> | null = null;
  let opening: Promise<void> | null = null;
  /** After a failed refresh on open, reads answer "no session" without a call until then (B163). */
  let openAgainAt = 0;
  /** One log in at a time: a second waits. */
  let logIns: Promise<unknown> = Promise.resolve();
  let leaving: { run: number; done: Promise<void> } | null = null;
  const channel =
    typeof BroadcastChannel === "undefined" ? null : new BroadcastChannel(LOG_OUT_CHANNEL);

  /** Who the page is told: no one once the session is emptied. */
  const shown = () => (current && !current.isEmptied ? current.session : null);
  const emit = () => {
    for (const listener of listeners) listener(shown());
  };
  /** The small card shows something else now. */
  const emitCard = () => {
    if (current?.isEmptied) emit();
  };
  /** A log in or an end: all that was asked before it is late now. */
  const change = (next: Current | null) => {
    run += 1;
    current = next;
    refreshing = null;
    clearTimeout(timer);
    client.setRealtimeToken(next?.keptIn === "cookie" ? next.session.accessToken : undefined);
    emit();
  };
  const refreshAt = (waitMs: number) => {
    clearTimeout(timer);
    timer = setTimeout(() => void refreshOnTime(), Math.max(0, waitMs));
  };

  const accept = (session: AuthSession, keptIn: Current["keptIn"]): AuthSession => {
    tab.release(keptIn === "tab");
    if (keptIn === "tab") tab.noteLogIn(leftOver);
    else tab.clearAll();
    change({ session, keptIn });
    return session;
  };
  const acceptCookie = (access: WebAccess): AuthSession => {
    leftOver = true;
    const { accessToken } = access;
    const session = accept({ accessToken, userId: userIdOf(accessToken) }, "cookie");
    refreshAt(Date.parse(access.expiresAt) - REFRESH_EARLY_MS - Date.now());
    return session;
  };
  const acceptTab = ({ accessToken, userId }: NewSession) => accept({ accessToken, userId }, "tab");
  /** In the tab if the API could not take it: never more persistence than asked. */
  const acceptRemembered = async (found: NewSession) => {
    const started = await api.start(found.accessToken, found.refreshToken);
    if (typeof started === "object") return acceptCookie(started);
    if (started === "lost") leftOver = true;
    return acceptTab(found);
  };
  const end = (asked: number) => {
    if (asked !== run || !current) return;
    if (current.keptIn === "tab") tab.clear();
    change(null);
  };

  /** "late": the run it was asked in is over. */
  const refreshCookie = async (): Promise<WebRefresh | "late"> => {
    const asked = run;
    if (!refreshing) {
      const call = api.refresh().finally(() => {
        if (refreshing === call) refreshing = null;
      });
      refreshing = call;
    }
    const answer = await refreshing;
    if (asked !== run) return "late";
    if (answer === "ended") leftOver = false;
    return answer;
  };
  /** Someone else's token means that they logged in in another tab: this one becomes theirs (B390). */
  const refreshed = (access: WebAccess) => {
    const { accessToken } = access;
    if (userIdOf(accessToken) !== current?.session.userId) return void acceptCookie(access);
    current.session = { ...current.session, accessToken };
    client.setRealtimeToken(accessToken);
    refreshAt(Date.parse(access.expiresAt) - REFRESH_EARLY_MS - Date.now());
    emit();
  };
  const renewCookie = async () => {
    const answer = await refreshCookie();
    if (typeof answer === "object") refreshed(answer);
    return answer;
  };
  async function refreshOnTime() {
    // Ended: no more timed tries. The next 401 tries once more, then ends it and log in shows.
    if ((await renewCookie()) === "failed") refreshAt(REFRESH_RETRY_MS);
  }

  /** Ends the tab's session at Supabase, by the tokens it has now. False: it may live on there. */
  const endTabTokens = async () => {
    const tokens = tab.tokens();
    return !tokens || (await client.endAtSupabase(tokens));
  };
  /** Ends the tab's session here at once, and at Supabase. */
  const leaveTab = () => {
    const ending = endTabTokens();
    end(run);
    return ending;
  };
  const isTabOf = (userId: string) =>
    current?.keptIn === "tab" && current.session.userId === userId;
  /** The newest token of the same person: a 401 is compared with it (B491). */
  const keepNewest = (session: AuthSession | null) => {
    if (current && session && isTabOf(session.userId)) current.session = session;
  };
  /**
   * The tab's session is dead, by a 401 or by supabase-js. Once Log out was pressed with the flag up
   * the browser may still remember them: the data and tokens go, the person stays for the retry.
   */
  const endDead = () => {
    if (!current || !tab.isPressed()) return void leaveTab();
    // One try at Supabase: the retry then has only the cookie left to end.
    void endTabTokens();
    tab.clearSession();
    current = { ...current, session: { ...current.session, accessToken: "" }, isEmptied: true };
    client.setRealtimeToken();
    emit();
  };
  /** Their Log out in another tab ends the session here too, also one that could not open (B442). */
  channel?.addEventListener("message", ({ data }: MessageEvent<LogOutMessage>) => {
    if (current?.keptIn === "cookie") return;
    const session = current?.session ?? tab.savedSession();
    if (session?.userId !== data.userId || tab.loggedInAt() > data.pressedAt) return;
    // Opened first, so the session run ends and its clean up runs (B390).
    if (!current) change({ session, keptIn: "tab" });
    void leaveTab();
  });

  /** Ends this person's remembered session. False: the browser may still remember it. */
  const endCookie = async (userId: string) => {
    const isEnded = !stayLoggedIn || (await api.end(userId));
    if (!isEnded) leftOver = true;
    return isEnded;
  };

  /** The browser may remember them, so a failure keeps them signed in: a reload would too. */
  const endIfDone = (asked: number, isDone: boolean) => {
    if (asked !== run) return;
    if (!isDone) throw new Error("Log out failed. Try again");
    tab.clearAll();
    end(asked);
  };
  const leaveCookie = async (message: LogOutMessage) => {
    const asked = run;
    const isDone = await endCookie(message.userId);
    // Its run is over: no one is left here to try again, so the other tabs hear it anyway.
    if (isDone || asked !== run) channel?.postMessage(message);
    if (isDone && asked === run) leftOver = false;
    endIfDone(asked, isDone);
  };
  /** A good answer here says nothing of another person's cookie, so `leftOver` stays. */
  const leaveFromTab = async (message: LogOutMessage) => {
    const asked = run;
    channel?.postMessage(message);
    if (!tab.isLeftOver()) {
      await Promise.all([leaveTab(), endCookie(message.userId)]);
      return;
    }
    tab.notePress();
    const isCookieEnded = await endCookie(message.userId);
    if (asked !== run) return;
    // Supabase last: while the cookie may live, the tab's session does too.
    endIfDone(asked, isCookieEnded && (await endTabTokens()));
  };
  const leave = ({ session: { userId }, keptIn }: Current): Promise<void> => {
    const message: LogOutMessage = { userId, pressedAt: Date.now() };
    return keptIn === "cookie" ? leaveCookie(message) : leaveFromTab(message);
  };

  /**
   * Looks at the browser's cookie while no one has been signed in since the page opened. A failed
   * answer (503, 429, network) shows log in but is not kept: the first read 30 s later asks again.
   */
  async function openCookie(): Promise<AuthSession | null> {
    if (!stayLoggedIn || tab.isPressed() || run > 0 || Date.now() < openAgainAt) return null;
    if (!opening) {
      // Log in shows while the answer is out.
      emit();
      opening = refreshCookie().then(async (answer) => {
        // A log in on its way decides who is here.
        await logIns;
        if (run > 0) return;
        if (typeof answer === "object") acceptCookie(answer);
        if (answer !== "failed") return;
        openAgainAt = Date.now() + REFRESH_RETRY_MS;
        opening = null;
      });
    }
    await opening;
    return shown();
  }

  /** With no one signed in, a log in on its way decides first. */
  const readSettled = async () => {
    // Before the read too, or it gets a token held for a session that has ended (B491).
    if (!current) await logIns;
    const saved = await client.readTab();
    if (!current) await logIns;
    return saved;
  };
  /** Log in failed: the last person's new token goes back to the tab, unless they left or were emptied. */
  const releaseHeld = (asked: number) => {
    const isBack = asked === run && !current?.isEmptied;
    tab.release(isBack);
    if (isBack) keepNewest(tab.savedSession());
  };

  const openTab = (session: AuthSession): AuthSession => {
    leftOver = tab.isLeftOver();
    change({ session, keptIn: "tab" });
    return session;
  };

  return {
    onChange(listener: (session: AuthSession | null) => void) {
      listeners.add(listener);
      return () => {
        listeners.delete(listener);
      };
    },
    /** `onChange` tells when it changed. */
    logOutCard(): LogOutCardState {
      if (!current?.isEmptied) return null;
      return leaving?.run === run ? "leaving" : "failed";
    },
    isRemembered: () => current?.keptIn === "cookie",

    /** Who is signed in, with a token that works. The first read opens the saved session. */
    async read(): Promise<AuthSession | null> {
      if (current?.keptIn === "cookie") return current.session;
      const asked = run;
      const before = current?.session.accessToken;
      const saved = await readSettled();
      if (asked !== run || current?.isEmptied) return shown();
      // A newer token came during the read: what was read may be the older one.
      if (current?.session.accessToken === before) keepNewest(saved);
      // While a log in runs, supabase-js already holds the new person's.
      if (current) return !saved || isTabOf(saved.userId) ? saved : current.session;
      if (!saved) return openCookie();
      return openTab(saved);
    },

    /**
     * One log in: `ask` gets the session from supabase-js, which only holds it meanwhile. It shows
     * when it is settled: with `remember` once the API's cookie has it or could not take it.
     */
    logIn(remember: boolean, ask: () => Promise<NewSession | null>): Promise<AuthSession | null> {
      const done = logIns.then(async () => {
        const asked = run;
        tab.hold();
        try {
          if (remember) await client.stopAutoRefresh();
          const found = await ask();
          if (!found) return null;
          return remember ? await acceptRemembered(found) : acceptTab(found);
        } finally {
          releaseHeld(asked);
          if (current?.keptIn !== "cookie") await client.resumeAutoRefresh();
        }
      });
      logIns = done.catch(() => undefined);
      return done;
    },

    /** supabase-js refreshed the tab's session, or found it dead (null). */
    tabChanged(session: AuthSession | null) {
      if (tab.isHeld() || current?.keptIn !== "tab") return;
      // A late token of supabase-js brings no one back.
      if (current.isEmptied) return tab.clearSession();
      if (!session) return endDead();
      if (session.userId !== current.session.userId) return;
      current.session = session;
      emit();
    },

    /**
     * The Log out button. It ends the person of the press, or no one; a second press gets the
     * first one's answer. Throws when they stay signed in, as the browser would still know them.
     */
    logOut(): Promise<void> {
      if (!current) return Promise.resolve();
      if (leaving?.run === run) return leaving.done;
      const mine = { run, done: leave(current) };
      leaving = mine;
      emitCard();
      const settle = () => {
        if (leaving !== mine) return;
        leaving = null;
        // The card says now that it failed.
        emitCard();
      };
      mine.done.then(settle, settle);
      return mine.done;
    },

    /** One refresh now (B275 setup): true when a new token is kept. */
    renewCookie: async () => typeof (await renewCookie()) === "object",

    /** A 401 ends only this tab's session, never through `endWebSession`: see `renewAfter401`. */
    endAfter401(sentToken: string | null) {
      if (current?.keptIn === "tab" && current.session.accessToken === sentToken) endDead();
    },
    /**
     * One refresh: true means retry with the new token. False answers the first 401: after "ended"
     * log in shows; after "failed" (503, 429, network) the session is kept.
     */
    async renewAfter401(): Promise<boolean> {
      const asked = run;
      const answer = await renewCookie();
      if (answer === "ended") end(asked);
      return typeof answer === "object";
    },
  };
}

export type SessionOwner = ReturnType<typeof createSessionOwner>;
