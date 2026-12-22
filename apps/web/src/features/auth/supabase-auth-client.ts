// AuthClient on Supabase for the owner web (login spec, B11), adopting the session the API's
// password log in answers (B134), and LiveJobs on Supabase
// Realtime on the same client (B122), so the channel carries the tab's session token. The only
// web file that imports supabase-js. Same calls as the phone adapter; the session lives in the tab
// only, or with "Stay logged in" (B118) in the API's HttpOnly cookie and an access token in memory.
// One owner of the refresh token (B277): with the box ticked supabase-js auto refresh is stopped
// before it takes the session, so only the API's cookie refreshes; it starts again on tab-only
// and on any later box-off log in.
// The publishable key is public by design; RLS and the API protect data.
import { type AuthClient, type AuthSession, err, ok, type WebAccess } from "@jovi/shared";
import { createClient, type Session, type SupabaseClient } from "@supabase/supabase-js";
import { createCookieCalls } from "./cookie-calls";
import type { LiveJobs } from "./live-jobs";
import { tabStorage } from "./tab-storage";
import { createWebSessionApi, type WebRefresh } from "./web-session";

const toSession = (session: Session | null): AuthSession | null =>
  session ? { accessToken: session.access_token, userId: session.user.id } : null;

/** Tokens the API's password routes answer (B134). */
export interface SessionTokens {
  accessToken: string;
  refreshToken: string;
}

/**
 * Keeps a session the API minted: false when it can't be kept. `remember` is the "Stay logged
 * in" box (B118). Same shape as the shared `SessionAdopter`, so the shared reset steps use it.
 */
export interface WebSessionAdopter {
  adoptSession(tokens: SessionTokens, options?: { remember?: boolean }): Promise<boolean>;
}

/** No Supabase in config: nothing is kept, log in fails closed. */
export const noSessionAdopter: WebSessionAdopter = { adoptSession: async () => false };

/** Asks for a new access token now (B275: after the business setup); false when it failed. */
export interface SessionRefresher {
  refreshSession(): Promise<boolean>;
}

/** No Supabase in config: nothing to refresh, the setup fails closed. */
export const noSessionRefresher: SessionRefresher = { refreshSession: async () => false };

/** The remembered session (B118), for the API client's one refresh after a 401. */
export interface RememberedSession {
  isOn(): boolean;
  /**
   * One refresh: true means retry with the new token. False answers the first 401: after "ended"
   * the session ends and log in shows; after "failed" (503, 429, network) it is kept.
   */
  renewAfter401(): Promise<boolean>;
}

export const noRememberedSession: RememberedSession = {
  isOn: () => false,
  renewAfter401: async () => false,
};

/** Ask for a new access token this long before the old one expires. */
const REFRESH_EARLY_MS = 60 * 1000;
/** After a refresh that failed for a reason other than a dead session. */
const REFRESH_RETRY_MS = 30 * 1000;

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

/**
 * supabase-js storage that can hold a new log in in memory: with the box ticked the session is
 * never written to the tab, and is either forgotten (handed to the API) or moved to the tab.
 */
function holdableTabStorage(authOf: () => SupabaseClient["auth"]) {
  let held: Map<string, string> | null = null;
  /** Auto refresh was stopped by a ticked log in and not started again yet. */
  let stopped = false;
  /** Tab-only: supabase-js owns the refresh token again (B97). */
  const resume = async () => {
    if (!stopped) return;
    stopped = false;
    await authOf().startAutoRefresh();
  };
  return {
    storage: {
      getItem: (key: string) => (held ? (held.get(key) ?? null) : tabStorage.getItem(key)),
      setItem: (key: string, value: string) =>
        held ? void held.set(key, value) : tabStorage.setItem(key, value),
      removeItem: (key: string) => (held ? void held.delete(key) : tabStorage.removeItem(key)),
    },
    async hold() {
      held = new Map();
      try {
        // B277: the cookie, not supabase-js, will own this refresh token (rotation reuse ends it).
        // Wait for start up first: it adds the visible-again refresh that stop must remove.
        await authOf().initialize();
        stopped = true;
        await authOf().stopAutoRefresh();
      } catch (error) {
        held = null;
        throw error;
      }
    },
    /** Forgets the held session without signing out (that would end it on the server). */
    forget() {
      held = null;
    },
    /** A box-off log in: refresh runs even after an earlier remembered log in on this tab. */
    resume,
    async moveToTab() {
      const items = held ?? new Map<string, string>();
      held = null;
      for (const [key, value] of items) tabStorage.setItem(key, value);
      await resume();
    },
  };
}

/** One Supabase client for the tab: sign in and the live jobs watch. */
export function createSupabaseWeb(
  url: string,
  publishableKey: string,
  options: { stayLoggedIn?: boolean } = {},
): {
  authClient: AuthClient;
  adopter: WebSessionAdopter;
  refresher: SessionRefresher;
  liveJobs: LiveJobs;
  remembered: RememberedSession;
} {
  // The storage is made before the client it serves: it reaches the client when used.
  const holdable = holdableTabStorage(() => supabase.auth);
  const supabase = createClient(url, publishableKey, {
    auth: {
      storage: holdable.storage,
      persistSession: true,
      autoRefreshToken: true,
      detectSessionInUrl: false,
    },
    // Read fetch at call time, so tests and polyfills can swap it.
    global: { fetch: (input, init) => fetch(input, init) },
  });

  const remembered = rememberedOn(supabase, options.stayLoggedIn === true);
  const keepSession = sessionKeeper(holdable, remembered);
  return {
    authClient: authClientOn(supabase, holdable, remembered, keepSession),
    adopter: {
      async adoptSession(tokens, adoptOptions) {
        if (adoptOptions?.remember) await holdable.hold();
        else await holdable.resume();
        const { data, error } = await supabase.auth.setSession({
          access_token: tokens.accessToken,
          refresh_token: tokens.refreshToken,
        });
        if (error || !data.session) {
          await holdable.moveToTab();
          return false;
        }
        await keepSession(data.session, adoptOptions?.remember === true);
        return true;
      },
    },
    refresher: {
      // Remembered: the API's cookie owns the refresh token (B277); else supabase-js does.
      async refreshSession() {
        if (remembered.isOn()) return remembered.renew();
        const { data, error } = await supabase.auth.refreshSession();
        return !error && data.session !== null;
      },
    },
    liveJobs: liveJobsOn(supabase),
    remembered,
  };
}

/** The remembered session: the access token in memory, refreshed through the API's cookie. */
function rememberedOn(supabase: SupabaseClient, stayLoggedIn: boolean) {
  const api = createWebSessionApi();
  const cookieCalls = createCookieCalls();
  const listeners = new Set<(session: AuthSession | null) => void>();
  let memory: { session: AuthSession; expiresAt: number } | null = null;
  let timer: ReturnType<typeof setTimeout> | undefined;
  let inFlight: Promise<WebRefresh> | null = null;
  /** One up at each log in and end, so an answer asked before it is known as late (B390). */
  let run = 0;
  let opening: Promise<void> | null = null;
  /** After a failed refresh on open, reads answer "no session" without a call until then (B163). */
  let openAgainAt = 0;

  const emit = (session: AuthSession | null) => {
    for (const listener of listeners) listener(session);
  };
  const refreshOnce = () => {
    if (inFlight) return inFlight;
    const asked = cookieCalls.track(api.refresh()).finally(() => {
      if (inFlight === asked) inFlight = null;
    });
    inFlight = asked;
    return asked;
  };
  /**
   * "late": a log in or an end came before it answered (B390). Callers drop it: keeping it would
   * sign the last person back in. An answer in time may be for someone else: they logged in in
   * another tab, so the shared cookie is theirs. Callers keep that one, and this tab becomes theirs.
   */
  const refreshNow = async (): Promise<WebRefresh | "late"> => {
    const asked = run;
    const answer = await refreshOnce();
    return asked === run ? answer : "late";
  };
  /** The next person never joins a refresh asked for the last one. */
  const nextRun = () => {
    run += 1;
    inFlight = null;
  };
  const schedule = (waitMs: number) => {
    clearTimeout(timer);
    timer = setTimeout(() => void timed(), Math.max(0, waitMs));
  };
  const keep = (access: WebAccess): AuthSession => {
    const session = { accessToken: access.accessToken, userId: userIdOf(access.accessToken) };
    memory = { session, expiresAt: Date.parse(access.expiresAt) };
    void supabase.realtime.setAuth(access.accessToken);
    schedule(memory.expiresAt - REFRESH_EARLY_MS - Date.now());
    emit(session);
    return session;
  };
  /** Someone may log in while it ends: theirs stays (B390). False: the server did not end it. */
  const endOnServer = async () => {
    const asked = run;
    const ended = await cookieCalls.track(api.end());
    return { ended, late: asked !== run };
  };
  const forget = () => {
    nextRun();
    memory = null;
    clearTimeout(timer);
    // Back to the client's own token (none): the channel stops carrying the old one.
    void supabase.realtime.setAuth();
    emit(null);
  };
  const isAccess = (answer: WebRefresh | "late"): answer is WebAccess => typeof answer === "object";
  async function timed() {
    const answer = await refreshNow();
    if (isAccess(answer)) keep(answer);
    // Ended: no more timed tries. The next 401 tries once more, then ends it and log in shows.
    else if (answer === "failed") schedule(REFRESH_RETRY_MS);
  }

  return {
    listeners,
    current: () => memory?.session ?? null,
    /** A new log in was accepted: it replaces what the cookie gave, or is still to give (B390). */
    replaceWith(session: AuthSession) {
      nextRun();
      if (!memory) return;
      memory = null;
      clearTimeout(timer);
      void supabase.realtime.setAuth();
      emit(session);
    },
    /** Keeps a new log in. */
    begin(access: WebAccess): AuthSession {
      nextRun();
      return keep(access);
    },
    /**
     * Hands a new log in to the cookie, after older calls that could overwrite it (B390). Null: it
     * stays tab-only. "late": someone logged in or out meanwhile, so its cookie is ended.
     */
    start(accessToken: string, refreshToken: string): Promise<WebAccess | null | "late"> {
      const asked = run;
      const handOver = async () => {
        // Asked before this call is tracked itself, so it never waits for itself.
        const inTime = await cookieCalls.landed();
        if (asked !== run) return "late";
        if (!inTime) return null;
        const access = await api.start(accessToken, refreshToken);
        if (asked === run) return access;
        if (access) await api.end();
        return "late";
      };
      return cookieCalls.track(handOver());
    },
    /** A tab-only log out: a hand over still on its way must not sign the person back in. */
    dropStart: nextRun,
    /**
     * Once per page open, with no tab session: the cookie may hold a remembered one. A failed
     * answer (503, 429, network) shows log in but is not kept: the first read 30 s later asks again.
     * Log in shows while it is out, so a late answer never replaces who logged in meanwhile (B390).
     */
    async open(): Promise<AuthSession | null> {
      if (!stayLoggedIn || Date.now() < openAgainAt) return null;
      opening ??= refreshNow().then((answer) => {
        if (isAccess(answer)) keep(answer);
        else if (answer === "failed") {
          openAgainAt = Date.now() + REFRESH_RETRY_MS;
          opening = null;
        }
      });
      await opening;
      return memory?.session ?? null;
    },
    /** Ends it on the server first; a failure throws, so the person stays signed in. */
    async end() {
      const { ended, late } = await endOnServer();
      if (!ended) throw new Error("Log out failed. Try again");
      if (!late) forget();
    },
    isOn: () => memory !== null,
    /** One refresh now (B275 setup): true when a new token is kept. */
    async renew() {
      const answer = await refreshNow();
      if (!isAccess(answer)) return false;
      keep(answer);
      return true;
    },
    async renewAfter401() {
      const answer = await refreshNow();
      if (isAccess(answer)) {
        keep(answer);
        return true;
      }
      // Not ended (API or network down): keep the session, the person can try again.
      if (answer === "failed" || answer === "late") return false;
      const { late } = await endOnServer();
      if (!late) forget();
      return false;
    },
  };
}

function liveJobsOn(supabase: SupabaseClient): LiveJobs {
  return {
    watch(businessId, { onChange, onStatus }) {
      let stopped = false;
      onStatus("connecting");
      const channel = supabase
        .channel(`jobs:${businessId}`)
        .on(
          "postgres_changes",
          // jobs.board_changes: one signal row per business, no personal data (ADR 0011).
          {
            event: "*",
            schema: "jobs",
            table: "board_changes",
            filter: `business_id=eq.${businessId}`,
          },
          // Never pass the row on: the dashboard asks the API again.
          () => {
            if (!stopped) onChange();
          },
        )
        .subscribe((status) => {
          if (!stopped) onStatus(status === "SUBSCRIBED" ? "live" : "down");
        });
      return () => {
        stopped = true;
        void supabase.removeChannel(channel);
      };
    },
  };
}

/**
 * After supabase-js took a new session (held in memory when `remember`): unticked it stays in
 * the tab; ticked it goes to the API's cookie, or to the tab if that fails (never more
 * persistence than asked).
 */
function sessionKeeper(
  holdable: ReturnType<typeof holdableTabStorage>,
  remembered: ReturnType<typeof rememberedOn>,
) {
  return async (session: Session, remember: boolean): Promise<AuthSession> => {
    const tabSession = { accessToken: session.access_token, userId: session.user.id };
    remembered.replaceWith(tabSession);
    if (!remember) return tabSession;
    const started = await remembered.start(session.access_token, session.refresh_token);
    // The storage may hold the next log in by now: leave it alone.
    if (started === "late") return tabSession;
    if (!started) {
      await holdable.moveToTab();
      return tabSession;
    }
    holdable.forget();
    return remembered.begin(started);
  };
}

function authClientOn(
  supabase: SupabaseClient,
  holdable: ReturnType<typeof holdableTabStorage>,
  remembered: ReturnType<typeof rememberedOn>,
  keepSession: ReturnType<typeof sessionKeeper>,
): AuthClient {
  // An error here (bad saved session) means nobody is signed in: log in shows, fail closed.
  const tabSession = async () => toSession((await supabase.auth.getSession()).data.session);
  return {
    async sendCode(phone) {
      const { error } = await supabase.auth.signInWithOtp({ phone });
      return error ? err("send_failed") : ok(null);
    },
    async verifyCode(phone, code, options) {
      if (options?.remember) await holdable.hold();
      else await holdable.resume();
      const { data, error } = await supabase.auth.verifyOtp({ phone, token: code, type: "sms" });
      const session = toSession(data.session);
      if (!session || error || !data.session) {
        await holdable.moveToTab();
        // 4xx is a wrong or expired code; anything else (network, 5xx, 429) is "try again".
        const status = error?.status ?? 0;
        return status >= 400 && status < 500 && status !== 429
          ? err("wrong_code")
          : err("verify_failed");
      }
      return ok(await keepSession(data.session, options?.remember === true));
    },
    async getSession() {
      const kept = remembered.current();
      if (kept) return kept;
      // The tab is read again: someone may have logged in with the box off while it opened (B390).
      return (await tabSession()) ?? (await remembered.open()) ?? tabSession();
    },
    onSessionChange(listener) {
      // supabase-js holds no session while remembered, so its events count only otherwise.
      const { data } = supabase.auth.onAuthStateChange((_event, session) => {
        if (!remembered.isOn()) listener(toSession(session));
      });
      remembered.listeners.add(listener);
      return () => {
        data.subscription.unsubscribe();
        remembered.listeners.delete(listener);
      };
    },
    async signOut() {
      if (remembered.isOn()) return remembered.end();
      remembered.dropStart();
      // "local": this tab only, so the saved session goes even when the server call fails.
      // Signing out everywhere is Login & security (B44).
      await supabase.auth.signOut({ scope: "local" });
      // A log in still held for the cookie is over: the storage is the tab's again.
      await holdable.moveToTab();
    },
  };
}
